"""Descriptive speech metrics. Missing measurements invalidate the whole result."""

import re

import av
import librosa
import numpy as np

from app.agents.contracts import SpeechEvaluationSchema


SAMPLE_RATE = 16000
FRAME_LENGTH = 1024  # 64 ms, long enough for multiple cycles at the lower limit.
HOP_LENGTH = 768  # Track every 48 ms, retaining 16 ms of overlap between frames.
PITCH_RESOLUTION = 0.2  # Five bins per semitone reduce pYIN's tracking cost.
MIN_HZ, MAX_HZ = 60, 500  # Search range for speech fundamentals.
SILENCE_DB = -40  # Ignore codec residue below 1% of peak frame RMS.
MIN_VOICING_PROBABILITY = 0.3  # Reject weak estimates even when pYIN labels them voiced.
MIN_USABLE_FRAMES = 10  # About half a second if consecutive at the current hop.
FILLERS = re.compile(r"\b(?:um+|uh+|erm+|er+|ah+|hmm+|you\s+know|i\s+mean)\b", re.I)

# Illustrative full-scale anchors, not targets or validated quality cutoffs.
# Equal contributions describe pace, filler frequency and pitch spread.
FULL_WPM = 240
FULL_FILLER_FRACTION = 0.10  # One filler event per ten words.
FULL_PITCH_SD_HZ = 60


def _decode(path: str) -> np.ndarray:
    # Open locally and decode WebM/Opus through PyAV's bundled FFmpeg libraries.
    converter = av.AudioResampler(format="flt", layout="mono", rate=SAMPLE_RATE)
    with open(path, "rb") as source, av.open(source) as container:
        if not container.streams.audio:
            return np.empty(0)
        chunks = []
        for frame in container.decode(audio=0):
            if frame.is_corrupt:
                raise ValueError("Corrupt audio frame")
            chunks.extend(out.to_ndarray().ravel() for out in converter.resample(frame))
        chunks.extend(out.to_ndarray().ravel() for out in converter.resample(None))
    return np.concatenate(chunks) if chunks else np.empty(0)


def evaluate_speech(audio_path: str, transcript: str) -> dict | None:
    """Return a 0–10 activity index. Higher means more of the measured features."""
    words = len(transcript.split()) if transcript else 0
    if not audio_path or not words:
        return None
    try:
        samples = _decode(audio_path)
    except (OSError, ValueError, av.error.FFmpegError, EOFError):
        return None
    if samples.size < FRAME_LENGTH or not np.isfinite(samples).all() or not samples.any():
        return None

    pitch, voiced, voicing_probability = librosa.pyin(
        samples, sr=SAMPLE_RATE, fmin=MIN_HZ, fmax=MAX_HZ,
        frame_length=FRAME_LENGTH, hop_length=HOP_LENGTH,
        resolution=PITCH_RESOLUTION, center=False,
    )
    rms = librosa.feature.rms(
        y=samples, frame_length=FRAME_LENGTH, hop_length=HOP_LENGTH, center=False,
    )[0]
    audible = rms > rms.max() * 10 ** (SILENCE_DB / 20)
    confident = voicing_probability >= MIN_VOICING_PROBABILITY
    usable = pitch[voiced & confident & audible & np.isfinite(pitch)]
    if usable.size < MIN_USABLE_FRAMES:
        return None

    wpm = words * 60 * SAMPLE_RATE / samples.size
    fillers = len(FILLERS.findall(transcript))
    spread = float(np.std(usable))
    features = (wpm / FULL_WPM, fillers / words / FULL_FILLER_FRACTION,
                spread / FULL_PITCH_SD_HZ)
    score = 10 * sum(min(value, 1) for value in features) / len(features)
    return SpeechEvaluationSchema(
        score=round(score, 1), wpm=round(wpm, 1),
        filler_count=fillers, pitch_variation=round(spread, 2),
    ).model_dump()
