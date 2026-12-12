import logging
import os
from functools import lru_cache
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

from faster_whisper import WhisperModel

logger = logging.getLogger(__name__)


MAX_AUDIO_SIZE = 10 * 1024 * 1024
MIN_AUDIO_DURATION = 0.25
SUPPORTED_FORMATS = {".webm"}
_QUIET_PEAK_THRESHOLD = 0.15
_MIN_SIGNAL_PEAK = 0.0005
_NON_SILENCE_PEAK = 0.002
_NON_SILENCE_RMS = 0.0004
_MAX_GAIN_BOOST = 10.0


class STTError(Exception):
    def __init__(self, message: str, code: str):
        self.message = message
        self.code = code
        super().__init__(message)


@lru_cache(maxsize=1)
def _get_model() -> WhisperModel:
    from app.core.config import settings
    model_size = settings.PREP_PILOT_WHISPER_MODEL
    return WhisperModel(
        model_size,
        device="cpu",
        compute_type="int8",
    )


def initialize_model() -> None:
    """Load and cache the Whisper model during application startup."""
    _get_model()


def _iter_valid_audio_frames(container, av_module):
    iterator = iter(container.decode(audio=0))
    while True:
        try:
            yield next(iterator)
        except StopIteration:
            break
        except av_module.error.InvalidDataError:
            continue


def _decode_audio_fallback(path: Path):
    """Decode WebM/audio to 16 kHz mono float32 waveform for PyAV >= 17 compatibility."""
    import av
    import numpy as np

    container = av.open(str(path), mode="r")
    try:
        audio_streams = [s for s in container.streams if s.type == "audio"]
        if not audio_streams:
            raise STTError("Audio stream not found.", "AUDIO_TRANSCRIPTION_FAILED")

        resampler = av.audio.resampler.AudioResampler(
            format="fltp",
            layout="mono",
            rate=16000,
        )
        chunks = []
        for frame in _iter_valid_audio_frames(container, av):
            frame.pts = None
            for resampled in resampler.resample(frame):
                chunks.append(resampled.to_ndarray().reshape(-1))
        for resampled in resampler.resample(None):
            chunks.append(resampled.to_ndarray().reshape(-1))
    finally:
        container.close()

    if not chunks:
        return np.zeros(0, dtype=np.float32)
    waveform = np.concatenate(chunks).astype(np.float32)
    return np.nan_to_num(waveform, nan=0.0, posinf=1.0, neginf=-1.0)


def _prepare_waveform(waveform):
    """Remove DC offset and compute signal stats; apply bounded gain on quiet mics."""
    import numpy as np

    if waveform.size == 0:
        return waveform, 0.0, 0.0, 0.0

    centered = waveform - np.mean(waveform)
    rms = float(np.sqrt(np.mean(centered ** 2)))
    peak = float(np.max(np.abs(centered)))
    duration_sec = float(centered.size) / 16000.0

    if _MIN_SIGNAL_PEAK < peak < _QUIET_PEAK_THRESHOLD:
        gain = min(_MAX_GAIN_BOOST, 0.25 / peak)
        processed = np.clip(centered * gain, -1.0, 1.0).astype(np.float32)
    else:
        processed = centered.astype(np.float32)

    return processed, duration_sec, rms, peak


def _join_segments(segments) -> str:
    return " ".join(
        segment.text.strip()
        for segment in segments
        if getattr(segment, "text", "").strip()
    ).strip()


def transcribe(audio_path: str) -> dict:
    path = Path(audio_path)

    if not path.is_file():
        raise STTError("Audio file not found.", "AUDIO_NOT_FOUND")

    if path.suffix.lower() not in SUPPORTED_FORMATS:
        raise STTError("Unsupported audio format.", "UNSUPPORTED_AUDIO_FORMAT")

    file_size = path.stat().st_size
    if file_size == 0:
        raise STTError("Audio file is empty.", "EMPTY_AUDIO")
    if file_size > MAX_AUDIO_SIZE:
        raise STTError("Audio file exceeds the 10 MB limit.", "AUDIO_TOO_LARGE")

    try:
        model = _get_model()
        waveform = None
        decoded_duration = 0.0
        rms = 0.0
        peak = 0.0

        try:
            segments, info = model.transcribe(
                str(path),
                beam_size=1,
                vad_filter=True,
                vad_parameters={"threshold": 0.35, "min_silence_duration_ms": 200},
            )
        except TypeError as type_exc:
            if "metadata_errors" not in str(type_exc):
                raise
            raw_waveform = _decode_audio_fallback(path)
            waveform, decoded_duration, rms, peak = _prepare_waveform(raw_waveform)
            segments, info = model.transcribe(
                waveform,
                beam_size=1,
                vad_filter=True,
                vad_parameters={"threshold": 0.35, "min_silence_duration_ms": 200},
            )
        segments = list(segments)

        duration = float(getattr(info, "duration", 0.0) or 0.0)
        if duration == 0.0 and decoded_duration > 0.0:
            duration = decoded_duration
        if duration == 0.0 and segments:
            duration = max(float(segment.end) for segment in segments)

        transcript = _join_segments(segments)

        # Fallback for short/soft/noisy speech clips that Silero VAD trimmed completely
        if (
            not transcript
            and waveform is not None
            and MIN_AUDIO_DURATION <= duration < 30.0
            and peak >= _NON_SILENCE_PEAK
            and rms >= _NON_SILENCE_RMS
        ):
            retry_segments, retry_info = model.transcribe(
                waveform,
                beam_size=1,
                vad_filter=False,
                no_speech_threshold=0.6,
                log_prob_threshold=-1.0,
            )
            filtered_segments = [
                seg
                for seg in retry_segments
                if getattr(seg, "text", "").strip()
                and getattr(seg, "no_speech_prob", 0.0) < 0.65
                and getattr(seg, "avg_logprob", 0.0) > -0.95
            ]
            transcript = _join_segments(filtered_segments)
            if transcript:
                info = retry_info

        if duration < MIN_AUDIO_DURATION:
            transcript = ""

        language = str(getattr(info, "language", None) or "unknown")
        logger.info(
            "STT processed size=%d duration=%.2fs rms=%.5f peak=%.5f chars=%d lang=%s",
            file_size,
            duration,
            rms,
            peak,
            len(transcript),
            language,
        )

        return {
            "transcript": transcript,
            "duration_sec": round(duration, 2),
            "language": language,
        }

    except STTError:
        raise
    except Exception as exc:
        raise STTError(
            "Audio could not be decoded or transcribed.",
            "AUDIO_TRANSCRIPTION_FAILED",
        ) from exc

