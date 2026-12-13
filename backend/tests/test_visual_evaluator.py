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
def test_invalid_eye_contact_average_is_not_replaced_by_the_last_frame(frame, value):
    frame["metrics"]["eyeContactPct"] = value
    assert evaluate_visual(frame) is None


def test_no_face_in_any_frame_scores_zero():
    payload = {"opted_in": True, "metrics": {"faceDetected": False, "eyeContactPct": 0}}
    assert evaluate_visual(payload) == {
        "score": 0.0,
        "eye_contact_pct": 0.0,
        "posture_stability": None,
        "gesture_frequency": None,
    }


@pytest.mark.parametrize("value", [None, False, "0", 50])
def test_missing_landmarks_only_accepts_a_real_zero(value):
    payload = {"opted_in": True, "metrics": {"faceDetected": False, "eyeContactPct": value}}
    assert evaluate_visual(payload) is None


def test_detector_failure_gives_no_result_even_with_an_earlier_face(frame):
    frame["metrics"].update({"eyeContactPct": None, "detectorFailed": True})
    assert evaluate_visual(frame) is None


def _half_out_of_frame(frame):
    for index, x in ((1, 1.02), (33, 0.9), (263, 1.08)):
        frame["landmarks"][index]["x"] = x


@pytest.mark.parametrize("partially_visible", [False, True], ids=["fully-visible", "half-out"])
def test_valid_average_is_kept_whatever_the_last_face_position(frame, partially_visible):
    if partially_visible:
        _half_out_of_frame(frame)
    frame["metrics"].update({"eyeContactPct": 40, "postureStability": 80})
    assert evaluate_visual(frame) == {
        "score": 5.2,
        "eye_contact_pct": 40.0,
        "posture_stability": 80.0,
        "gesture_frequency": None,
    }


def test_half_visible_face_without_a_measurement_gives_no_result(frame):
    _half_out_of_frame(frame)
    assert evaluate_visual(frame) is None


@pytest.mark.parametrize("damage", [
    lambda f: f.update(landmarks=f["landmarks"][:100]),
    lambda f: f.update(landmarks="face"),
    lambda f: f.update(metrics=[1, 2]),
    lambda f: f["landmarks"].__setitem__(1, None),
    lambda f: f["landmarks"][33].pop("x"),
    lambda f: f["landmarks"][263].update(x="0.5"),
    lambda f: f["landmarks"][263].update(x=True),
    lambda f: f["landmarks"][263].update(x=float("nan")),
    lambda f: f["landmarks"][263].update(x=float("inf")),
], ids=["too-few", "not-a-list", "bad-metrics", "point-not-object", "no-x",
        "text-x", "bool-x", "nan-x", "infinite-x"])
def test_malformed_payload_is_rejected_despite_a_valid_average(frame, damage):
    frame["metrics"]["eyeContactPct"] = 40
    damage(frame)
    assert evaluate_visual(frame) is None


@pytest.mark.parametrize("value", [121.0, 9999.0, float("inf")])
def test_out_of_range_gesture_frequency_is_ignored(frame, value):
    frame["metrics"]["gestureFrequency"] = value
    result = evaluate_visual(frame)
    assert result == {
        "score": 10.0,
        "eye_contact_pct": 100.0,
        "posture_stability": None,
        "gesture_frequency": None,
    }


def test_oversized_landmark_array_is_rejected(frame):
    frame["landmarks"] = [{"x": 0.5, "y": 0.5, "z": 0.0} for _ in range(1001)]
    assert evaluate_visual(frame) is None
