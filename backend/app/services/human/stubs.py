"""Cross-member stub functions for Module 4 (Human Interview).

Defined by Person 1 in the Phase 1 Contracts PR so Persons 2-5 can develop
and test in parallel. Delete or replace each stub only when its real
implementation merges in integration.
"""
import logging
from datetime import datetime, timezone

logger = logging.getLogger(__name__)


# ============================================================================
# Person 2 notifications (real implementations live in notifications.py;
# signatures and import path are unchanged for Person 3/4)
# ============================================================================

def send_booking_confirmation(human_interview_id: int) -> None:
    """Notify candidate and interviewer after booking (implemented by Person 2)."""
    from app.services.human.notifications import notify_booking_confirmation

    notify_booking_confirmation(human_interview_id)
    return None


def send_cancellation_notice(human_interview_id: int) -> None:
    """Notify participants when a booking is cancelled (implemented by Person 2)."""
    from app.services.human.notifications import notify_cancellation

    notify_cancellation(human_interview_id)
    return None


def send_feedback_reminder(human_interview_id: int) -> None:
    """Send a single feedback reminder to the interviewer (implemented by Person 2)."""
    from app.services.human.notifications import notify_feedback_reminder

    notify_feedback_reminder(human_interview_id)
    return None


# ============================================================================
# Person 1 stubs (Report Writer & Interviewer Auth Dependency)
# ============================================================================

def write_human_report(human_interview_id: int) -> dict:
    """Stub: return the final interview_reports row shape for human mode."""
    logger.info("[m4-stub] write_human_report(human_interview_id=%s)", human_interview_id)
    now_iso = datetime.now(timezone.utc).isoformat()
    return {
        "id": 0,
        "session_id": None,
        "interview_id": None,
        "mode": "human",
        "overall_score": None,
        "total_score": None,
        "strengths": [],
        "weaknesses": [],
        "advice": None,
        "speech_score": None,
        "visual_score": None,
        "status": "completed",
        "human_feedback_json": {
            "human_interview_id": human_interview_id,
            "content_rating": None,
            "communication_rating": None,
            "next_round": None,
            "purpose": None,
        },
        "completed_at": now_iso,
        "created_at": now_iso,
    }


def get_current_interviewer() -> dict:
    """Stub FastAPI dependency returning a fixed interviewer identity.

    Replace with real JWT + interviewer role validation in Phase 3 integration.
    """
    return {
        "interviewer_id": 1,
        "name": "Demo Interviewer",
        "email": "interviewer@prep-pilot.local",
    }
