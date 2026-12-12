"""Local, single-frame face alignment estimate from useLandmarks."""

from app.agents.contracts import VisualEvaluationSchema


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
    # Scale the only available percentage to 0-10. Head motion cannot
    # establish shoulder posture, and the face model does not track hands.
    return VisualEvaluationSchema(
        score=round(alignment / 10, 1),
        eye_contact_pct=alignment,
        posture_stability=None,
        gesture_frequency=None,
    ).model_dump()
