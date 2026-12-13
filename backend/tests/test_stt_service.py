from types import SimpleNamespace

import pytest

from app.services import stt_service


class FakeWhisperModel:
    def __init__(self, segments, duration=2.0, language="en"):
        self.segments = segments
        self.info = SimpleNamespace(duration=duration, language=language)

    def transcribe(self, audio_path, **kwargs):
        return iter(self.segments), self.info


def test_transcribe_returns_expected_result(tmp_path, monkeypatch):
    audio = tmp_path / "sample.webm"
    audio.write_bytes(b"fake webm data")

    segments = [
        SimpleNamespace(text=" Hello "),
        SimpleNamespace(text=" world "),
    ]
    monkeypatch.setattr(
        stt_service, "_get_model",
        lambda: FakeWhisperModel(segments, duration=2.4, language="en"),
    )

    result = stt_service.transcribe(str(audio))

    assert result == {
        "transcript": "Hello world",
        "duration_sec": 2.4,
        "language": "en",
    }


def test_transcribe_silence_returns_empty_transcript(tmp_path, monkeypatch):
    audio = tmp_path / "silence.webm"
    audio.write_bytes(b"fake webm data")
    monkeypatch.setattr(
        stt_service, "_get_model",
        lambda: FakeWhisperModel([], duration=1.5),
    )

    result = stt_service.transcribe(str(audio))

    assert result["transcript"] == ""
    assert result["duration_sec"] == 1.5


def test_transcribe_very_short_audio_returns_empty_transcript(tmp_path, monkeypatch):
    audio = tmp_path / "short.webm"
    audio.write_bytes(b"fake webm data")
    monkeypatch.setattr(
        stt_service, "_get_model",
        lambda: FakeWhisperModel(
            [SimpleNamespace(text="Hi")], duration=0.1
        ),
    )

    result = stt_service.transcribe(str(audio))

    assert result["transcript"] == ""


@pytest.mark.parametrize(
    ("filename", "content", "expected_code"),
    [
        ("missing.webm", None, "AUDIO_NOT_FOUND"),
        ("empty.webm", b"", "EMPTY_AUDIO"),
        ("wrong.txt", b"some data", "UNSUPPORTED_AUDIO_FORMAT"),
    ],
)
def test_transcribe_rejects_invalid_files(
    tmp_path, filename, content, expected_code
):
    audio = tmp_path / filename
    if content is not None:
        audio.write_bytes(content)

    with pytest.raises(stt_service.STTError) as error:
        stt_service.transcribe(str(audio))

    assert error.value.code == expected_code


def test_transcribe_rejects_files_over_size_limit(tmp_path):
    audio = tmp_path / "large.webm"
    audio.write_bytes(b"x" * (stt_service.MAX_AUDIO_SIZE + 1))

    with pytest.raises(stt_service.STTError) as error:
        stt_service.transcribe(str(audio))

    assert error.value.code == "AUDIO_TOO_LARGE"


def test_transcribe_endpoint_validates_format_and_cleans_up(client, db_session, monkeypatch):
    from app.api.v1 import interview as interview_api
    from app.models.profile import CandidateProfile

    owner = client.use_session(1)
    db_session.add(CandidateProfile(
        session_id=1, user_id=owner.id, target_role="Backend Engineer",
        job_description="Build APIs with FastAPI.",
    ))
    db_session.commit()
    monkeypatch.setattr(interview_api, "generate_questions", lambda **kwargs: [{
        "question_text": "How would you design a FastAPI service?",
        "based_on": "Job description", "type": "technical",
        "intent": "Assess API design", "expected_points": ["Routing"],
    }])

    start = client.post("/api/v1/interview/ai/start/1", json={"camera_opt_in": False})
    assert start.status_code == 200
    interview_id = start.json()["interview_id"]

    # Reject non-webm upload with consistent APIErrorResponse
    bad = client.post(
        f"/api/v1/interview/ai/{interview_id}/transcribe",
        files={"audio": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad.status_code == 415
    assert bad.json()["code"] == "UNSUPPORTED_AUDIO_FORMAT"

    # Reject empty webm upload
    empty = client.post(
        f"/api/v1/interview/ai/{interview_id}/transcribe",
        files={"audio": ("answer.webm", b"", "audio/webm")},
    )
    assert empty.status_code == 400
    assert empty.json()["code"] == "EMPTY_AUDIO"

    seen_paths = []

    def fake_transcribe(path: str):
        seen_paths.append(path)
        return {"transcript": "Microservices with FastAPI.", "duration_sec": 3.2, "language": "en"}

    monkeypatch.setattr(interview_api, "transcribe_audio_file", fake_transcribe)

    ok = client.post(
        f"/api/v1/interview/ai/{interview_id}/transcribe",
        files={"audio": ("answer.webm", b"fake-webm-bytes", "audio/webm;codecs=opus")},
    )
    assert ok.status_code == 200
    assert ok.json() == {
        "transcript": "Microservices with FastAPI.",
        "duration_sec": 3.2,
        "language": "en",
    }
    import os
    assert len(seen_paths) == 1
    assert not os.path.exists(seen_paths[0])

    # Accept octet-stream if filename is .webm (normalized blob fallback)
    ok_octet = client.post(
        f"/api/v1/interview/ai/{interview_id}/transcribe",
        files={"audio": ("answer.webm", b"fake-webm-bytes", "application/octet-stream")},
    )
    assert ok_octet.status_code == 200


def test_transcribe_uses_pyav_fallback_on_metadata_errors(tmp_path, monkeypatch):
    import numpy as np

    audio = tmp_path / "sample.webm"
    audio.write_bytes(b"fake webm data")

    calls = []

    class PyAV19FailingModel:
        def transcribe(self, audio_input, **kwargs):
            calls.append(type(audio_input).__name__)
            if isinstance(audio_input, str):
                raise TypeError("open() got an unexpected keyword argument 'metadata_errors'")
            return iter([SimpleNamespace(text="Fallback worked", end=1.2)]), SimpleNamespace(
                duration=1.2, language="en"
            )

    monkeypatch.setattr(stt_service, "_get_model", lambda: PyAV19FailingModel())
    monkeypatch.setattr(
        stt_service,
        "_decode_audio_fallback",
        lambda path: np.zeros(19200, dtype=np.float32),
    )

    result = stt_service.transcribe(str(audio))
    assert calls == ["str", "ndarray"]
    assert result == {"transcript": "Fallback worked", "duration_sec": 1.2, "language": "en"}


def test_decode_audio_fallback_decodes_real_webm_opus(tmp_path):
    import av
    import numpy as np

    webm_path = tmp_path / "tone.webm"
    container = av.open(str(webm_path), mode="w", format="webm")
    stream = container.add_stream("libopus", rate=48000)
    samples = (np.sin(2 * np.pi * 440 * np.arange(48000) / 48000.0) * 0.2).astype(np.float32)
    resampler = av.audio.resampler.AudioResampler(format="flt", layout="stereo", rate=48000)
    for start in range(0, len(samples), 960):
        chunk = samples[start:start + 960]
        if len(chunk) < 960:
            break
        stereo = np.stack([chunk, chunk], axis=0)
        frame = av.AudioFrame.from_ndarray(stereo, format="fltp", layout="stereo")
        frame.sample_rate = 48000
        for rframe in resampler.resample(frame):
            rframe.pts = None
            for pkt in stream.encode(rframe):
                container.mux(pkt)
    for rframe in resampler.resample(None):
        rframe.pts = None
        for pkt in stream.encode(rframe):
            container.mux(pkt)
    for pkt in stream.encode(None):
        container.mux(pkt)
    container.close()

    decoded = stt_service._decode_audio_fallback(webm_path)
    assert decoded.dtype == np.float32
    assert len(decoded) > 8000
    assert float(np.max(np.abs(decoded))) > 0.05


def test_prepare_waveform_normalizes_quiet_audio_and_preserves_silence():
    import numpy as np

    quiet = (np.sin(np.linspace(0, 20, 16000)) * 0.01 + 0.3).astype(np.float32)
    processed, duration, rms, peak = stt_service._prepare_waveform(quiet)
    assert round(duration, 2) == 1.0
    assert abs(float(np.mean(processed))) < 1e-4
    assert peak < 0.02
    assert rms > 0.005
    assert float(np.max(np.abs(processed))) > 0.05

    silence = np.zeros(16000, dtype=np.float32)
    sil_proc, sil_dur, sil_rms, sil_peak = stt_service._prepare_waveform(silence)
    assert sil_dur == 1.0
    assert sil_rms == 0.0
    assert sil_peak == 0.0
    assert float(np.max(np.abs(sil_proc))) == 0.0


def test_transcribe_retries_without_vad_for_non_silent_audio_and_filters_hallucinations(
    tmp_path, monkeypatch
):
    import numpy as np

    audio = tmp_path / "quiet.webm"
    audio.write_bytes(b"fake webm data")

    seen_vad = []

    class VadSensitiveModel:
        def transcribe(self, audio_input, **kwargs):
            if isinstance(audio_input, str):
                raise TypeError("open() got an unexpected keyword argument 'metadata_errors'")
            seen_vad.append(kwargs.get("vad_filter"))
            if kwargs.get("vad_filter"):
                return iter([]), SimpleNamespace(duration=1.5, language="en")
            return iter(
                [
                    SimpleNamespace(text="Thank you.", no_speech_prob=0.92, avg_logprob=-1.4),
                    SimpleNamespace(text="I built REST APIs.", no_speech_prob=0.1, avg_logprob=-0.3),
                ]
            ), SimpleNamespace(duration=1.5, language="en")

    monkeypatch.setattr(stt_service, "_get_model", lambda: VadSensitiveModel())
    monkeypatch.setattr(
        stt_service,
        "_decode_audio_fallback",
        lambda path: (np.sin(np.linspace(0, 100, 24000)) * 0.02).astype(np.float32),
    )

    result = stt_service.transcribe(str(audio))
    assert seen_vad == [True, False]
    assert result == {"transcript": "I built REST APIs.", "duration_sec": 1.5, "language": "en"}


def test_transcribe_does_not_retry_without_vad_on_digital_silence(tmp_path, monkeypatch):
    import numpy as np

    audio = tmp_path / "digital_silence.webm"
    audio.write_bytes(b"fake webm data")

    seen_vad = []

    class VadCountingModel:
        def transcribe(self, audio_input, **kwargs):
            if isinstance(audio_input, str):
                raise TypeError("open() got an unexpected keyword argument 'metadata_errors'")
            seen_vad.append(kwargs.get("vad_filter"))
            return iter([]), SimpleNamespace(duration=1.5, language="en")

    monkeypatch.setattr(stt_service, "_get_model", lambda: VadCountingModel())
    monkeypatch.setattr(
        stt_service,
        "_decode_audio_fallback",
        lambda path: np.zeros(24000, dtype=np.float32),
    )

    result = stt_service.transcribe(str(audio))
    assert seen_vad == [True]
    assert result["transcript"] == ""


