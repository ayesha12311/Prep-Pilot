"""Local face alignment estimate (with optional posture/gesture metrics) from useLandmarks."""

import math
from app.agents.contracts import VisualEvaluationSchema

MAX_LANDMARK_POINTS = 1000
MAX_GESTURE_FREQUENCY = 120.0


def _optional_metric(metrics: dict, key: str, *, upper: float | None = None) -> float | None:
    value = metrics.get(key)
    if type(value) not in (int, float) or isinstance(value, bool):
        return None
    if not math.isfinite(value) or value < 0:
        return None
    if upper is not None and value > upper:
        return None
    return round(float(value), 1)


def evaluate_visual(landmarks: dict) -> dict | None:
    """Expect the hook's landmarks array wrapped with the route's opt-in flag."""
    if not isinstance(landmarks, dict) or landmarks.get("opted_in") is not True:
        return None
    metrics = landmarks.get("metrics", {})
    if not isinstance(metrics, dict) or metrics.get("detectorFailed") is True:
        return None  # eye contact is unknown, so never fall back to a single frame
    face = landmarks.get("landmarks")
    # The face was looked for in every frame and never found: a measured zero.
    if (
        face is None
        and metrics.get("faceDetected") is False
        and _optional_metric(metrics, "eyeContactPct", upper=100.0) == 0
    ):
        return VisualEvaluationSchema(
            score=0.0, eye_contact_pct=0.0, posture_stability=None, gesture_frequency=None
        ).model_dump()
    if not isinstance(face, list) or len(face) <= 263 or len(face) > MAX_LANDMARK_POINTS:
        return None
    if metrics.get("faceDetected", True) is not True:
        return None

    # Only the normalized horizontal coordinates enter the hook's yaw estimate.
    points = [face[i] for i in (1, 33, 263)]
    for point in points:
        if not isinstance(point, dict):
            return None
        x = point.get("x")
        if type(x) not in (float, int) or (type(x) is float and not math.isfinite(x)):
            return None

    # The browser's whole-answer average is the measurement; the landmarks are only
    # one frame, which may be partly outside the picture.
    eye_contact = _optional_metric(metrics, "eyeContactPct", upper=100.0)
    if eye_contact is None:
        if "eyeContactPct" in metrics:
            return None  # an unusable measurement is never replaced by a single frame
        # Payload without an average: estimate from this frame, which must be fully visible.
        nose, left, right = (point["x"] for point in points)
        if not all(0 <= x <= 1 for x in (nose, left, right)) or left == right:
            return None
        # Mirror useLandmarks: nose offset from eye midpoint in units of eye span.
        # This estimates facing the camera, not actual gaze or emotional state.
        offset = abs(nose - (left + right) / 2) / max(0.01, abs(right - left))
        eye_contact = float(max(0, int((1 - 1.4 * offset) * 100 + 0.5)))

    posture_stability = _optional_metric(metrics, "postureStability", upper=100.0)
    gesture_frequency = _optional_metric(
        metrics, "gestureFrequency", upper=MAX_GESTURE_FREQUENCY
    )

    if posture_stability is not None:
        combined = eye_contact * 0.7 + posture_stability * 0.3
        score = round(min(10.0, max(0.0, combined / 10.0)), 1)
    else:
        score = round(eye_contact / 10, 1)

    return VisualEvaluationSchema(
        score=score,
        eye_contact_pct=eye_contact,
        posture_stability=posture_stability,
        gesture_frequency=gesture_frequency,
    ).model_dump()
