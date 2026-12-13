import pytest

from app.agents import evaluate_visual, stubs
from app.agents.visual_evaluator import evaluate_visual as real_visual


@pytest.fixture
def frame():
    face = [{"x": 0.5, "y": 0.5, "z": 0.0} for _ in range(478)]
    face[33]["x"], face[263]["x"] = 0.25, 0.75
    return {"opted_in": True, "landmarks": face, "metrics": {
        "faceDetected": True, "landmarkCount": 478, "headStability": 95,
    }}


@pytest.mark.parametrize("nose, expected", [(0.5, 100), (0.625, 65), (0.375, 65), (1, 0)])
def test_face_alignment_without_shoulders_or_hands(frame, nose, expected):
    assert stubs.evaluate_visual is evaluate_visual is real_visual
    frame["landmarks"][1]["x"] = nose
    assert evaluate_visual(frame) == {
        "score": expected / 10,
        "eye_contact_pct": float(expected),
        "posture_stability": None,
        "gesture_frequency": None,
    }


@pytest.mark.parametrize("value", [
    None, {}, [], "invalid", {"opted_in": True, "landmarks": []},
    {"opted_in": True, "landmarks": [{"x": 0.5}]},
    {"opted_in": True, "metrics": {"eyeContactPct": 85}},
])
def test_missing_landmarks(value):
    assert evaluate_visual(value) is None


@pytest.mark.parametrize("value", [None, True, "0.5", -1, 2, float("nan"), float("inf")])
def test_bad_coordinate(frame, value):
    frame["landmarks"][33]["x"] = value
    assert evaluate_visual(frame) is None


def test_degenerate_eyes(frame):
    frame["landmarks"][33] = frame["landmarks"][263]
    assert evaluate_visual(frame) is None


def test_no_face(frame):
    frame["metrics"]["faceDetected"] = False
    assert evaluate_visual(frame) is None


@pytest.mark.parametrize("flag", [False, "true", None])
def test_camera_off_or_invalid_consent(frame, flag):
    frame["opted_in"] = flag
    assert evaluate_visual(frame) is None


def test_face_with_measured_shoulder_and_hand_metrics(frame):
    frame["landmarks"][1]["x"] = 0.5
    frame["metrics"]["postureStability"] = 80
    frame["metrics"]["gestureFrequency"] = 12.4
    assert evaluate_visual(frame) == {
        "score": 9.4,
        "eye_contact_pct": 100.0,
        "posture_stability": 80.0,
        "gesture_frequency": 12.4,
    }


def test_invalid_posture_or_gesture_metrics_are_not_invented(frame):
    frame["landmarks"][1]["x"] = 0.5
    frame["metrics"]["postureStability"] = -5
    frame["metrics"]["gestureFrequency"] = float("nan")
    assert evaluate_visual(frame) == {
        "score": 10.0,
        "eye_contact_pct": 100.0,
        "posture_stability": None,
        "gesture_frequency": None,
    }


def test_whole_answer_eye_contact_average_beats_the_last_frame(frame):
    frame["landmarks"][1]["x"] = 1  # last frame looks fully away
    frame["metrics"]["eyeContactPct"] = 80
    result = evaluate_visual(frame)
    assert result["eye_contact_pct"] == 80.0
    assert result["score"] == 8.0


@pytest.mark.parametrize("value", [None, True, "80", -1, 101, float("nan")])
def test_bad_eye_contact_average_falls_back_to_frame(frame, value):
    frame["metrics"]["eyeContactPct"] = value
    assert evaluate_visual(frame)["eye_contact_pct"] == 100.0
