import wave

import av
import numpy as np
import pytest

from app.agents import evaluate_speech
from app.agents import speech_evaluator as speech


def write_audio(path, samples):
    pcm = (samples * 16000).astype("<i2")
    if path.suffix == ".wav":
        with wave.open(str(path), "wb") as output:
            output.setparams((1, 2, 48000, 0, "NONE", ""))
            output.writeframes(pcm.tobytes())
        return
    with av.open(str(path), "w") as output:
        stream = output.add_stream("libopus", rate=48000)
        stream.layout = "mono"
        frame = av.AudioFrame.from_ndarray(pcm[None, :], format="s16", layout="mono")
        frame.sample_rate = 48000
        output.mux(stream.encode(frame))
        output.mux(stream.encode(None))


@pytest.mark.parametrize("suffix", [".wav", ".webm"])
def test_metrics(tmp_path, suffix):
    path = tmp_path / ("answer" + suffix)
    t = np.arange(24000) / 48000
    write_audio(path, np.concatenate([
        np.sin(2 * np.pi * 180 * t), np.zeros_like(t),
        np.sin(2 * np.pi * 220 * t), np.zeros_like(t),
    ]))
    result = evaluate_speech(str(path), "Um, aluminum UH! okay")
    assert path.exists()
    assert set(result) == {"score", "wpm", "filler_count", "pitch_variation"}
    assert result["wpm"] == pytest.approx(120, abs=0.2)
    assert result["filler_count"] == 2
    assert result["pitch_variation"] == pytest.approx(20, abs=2)
    assert result["score"] == pytest.approx(6.1, abs=0.2)
    assert round(result["score"], 1) == result["score"]
    assert evaluate_speech(str(path), "  ") is None


def test_pitch_spread_with_unvoiced_noise(tmp_path):
    path = tmp_path / "modulated.webm"
    t = np.arange(48000) / 48000
    # Instantaneous pitch varies by +/-21 Hz. A sinusoid's SD is amplitude / sqrt(2).
    tone = np.sin(2 * np.pi * 180 * t + 7 * np.sin(2 * np.pi * 3 * t))
    noise = np.random.default_rng(42).uniform(-0.25, 0.25, t.size)
    write_audio(path, np.tile(np.concatenate([tone, noise]), 3))
    result = evaluate_speech(str(path), "one two three four five six")
    assert result["pitch_variation"] == pytest.approx(21 / np.sqrt(2), abs=1.5)
    assert result["wpm"] == pytest.approx(60, abs=0.1)
    assert result["filler_count"] == 0


def test_low_level_noise_before_clear_tone(tmp_path):
    path = tmp_path / "noisy_intro.webm"
    t = np.arange(48000) / 48000
    noise = np.random.default_rng(17).normal(0, 0.02, t.size)
    tone = np.sin(2 * np.pi * 220 * t)
    write_audio(path, np.concatenate([noise, tone]))
    result = evaluate_speech(str(path), "two words")
    assert result["pitch_variation"] < 2
    assert result["wpm"] == pytest.approx(60, abs=0.1)


def test_minimum_frames_after_confidence_filter(monkeypatch):
    n = speech.MIN_USABLE_FRAMES
    samples = np.ones(speech.FRAME_LENGTH + n * speech.HOP_LENGTH, dtype=np.float32)
    monkeypatch.setattr(speech, "_decode", lambda path: samples)
    pitch = np.full(n + 1, 220.0)
    pitch[-1] = 70.0
    probabilities = np.full(n + 1, speech.MIN_VOICING_PROBABILITY)
    probabilities[-1] -= 0.01
    monkeypatch.setattr(
        speech.librosa, "pyin",
        lambda *args, **kwargs: (pitch, np.ones(n + 1, dtype=bool), probabilities),
    )
    assert evaluate_speech("test.wav", "hello")["pitch_variation"] == 0.0
    probabilities[0] -= 0.01
    assert evaluate_speech("test.wav", "hello") is None


def test_unavailable(tmp_path):
    path = tmp_path / "answer.wav"
    assert evaluate_speech("", "hello") is None
    assert evaluate_speech(str(path), "hello") is None
    path.write_bytes(b"broken audio")
    assert evaluate_speech(str(path), "hello") is None
    for samples in (np.zeros(48000), np.ones(100)):
        write_audio(path, samples)
        assert evaluate_speech(str(path), "hello") is None
