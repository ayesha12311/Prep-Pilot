"""Local face alignment estimate (with optional posture/gesture metrics) from useLandmarks."""

import math
from app.agents.contracts import VisualEvaluationSchema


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
    face = landmarks.get("landmarks")
    if not isinstance(face, list) or len(face) <= 263:
        return None
    metrics = landmarks.get("metrics", {})
    if not isinstance(metrics, dict) or metrics.get("faceDetected", True) is not True:
        return None

    # Only the normalized horizontal coordinates enter the hook's yaw estimate.
    points = [face[i] for i in (1, 33, 263)]
    for point in points:
        if not isinstance(point, dict):
            return None
        x = point.get("x")
        if type(x) not in (float, int) or not 0 <= x <= 1:
            return None

    nose, left, right = (point["x"] for point in points)
    if left == right:
        return None
    # Mirror useLandmarks: nose offset from eye midpoint in units of eye span.
    # This estimates facing the camera, not actual gaze or emotional state.
    offset = abs(nose - (left + right) / 2) / max(0.01, abs(right - left))
    alignment = max(0, int((1 - 1.4 * offset) * 100 + 0.5))

    # Prefer the browser's whole-answer average; the landmarks are only one frame.
    eye_contact = _optional_metric(metrics, "eyeContactPct", upper=100.0)
    if eye_contact is None:
        eye_contact = float(alignment)

    posture_stability = _optional_metric(metrics, "postureStability", upper=100.0)
    gesture_frequency = _optional_metric(metrics, "gestureFrequency")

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
