"""Participant resolution, join window and live interview transitions."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.human_config import (
    FEEDBACK_REMINDER_HOURS, JITSI_DOMAIN, JOIN_EARLY_MIN, JOIN_GRACE_MIN,
)
from app.models.human_interview import HumanInterview, InterviewerSlot
from app.models.session import Session as CandidateSession
from app.schemas.human_contracts import RoomLifecycleResponse, RoomRoleEnum
from app.schemas.human_room import RoomJoinInfo


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class RoomError(Exception):
    def __init__(self, status_code: int, message: str, code: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.code = code


def resolve_room_participant(db, interview, authorization_header_user, interviewer_stub):
    user = authorization_header_user
    if user is not None:
        session = db.get(CandidateSession, interview.session_id)
        if session and session.user_id == user.id:
            return RoomRoleEnum.CANDIDATE, user.full_name or user.email or "Candidate"
    if interviewer_stub and interviewer_stub["interviewer_id"] == interview.interviewer_id:
        return RoomRoleEnum.INTERVIEWER, interviewer_stub["name"]
    raise RoomError(403, "You are not a participant of this interview.", "NOT_PARTICIPANT")


def get_interview_or_404(db: Session, human_interview_id: int) -> HumanInterview:
    interview = db.get(HumanInterview, human_interview_id)
    if interview is None:
        raise RoomError(404, "Interview not found.", "INTERVIEW_NOT_FOUND")
    return interview


def compute_window(interview):
    end = interview.slot.end_time
    opens = interview.scheduled_start - timedelta(minutes=JOIN_EARLY_MIN)
    closes = end + timedelta(minutes=JOIN_GRACE_MIN)
    return end, opens, closes


def mark_no_shows(db: Session, now: datetime | None = None) -> int:
    cutoff = (now or _utcnow()) - timedelta(minutes=JOIN_GRACE_MIN)
    count = db.query(HumanInterview).filter(
        HumanInterview.status == "scheduled",
        HumanInterview.slot.has(InterviewerSlot.end_time < cutoff),
    ).update({"status": "no_show"}, synchronize_session="fetch")
    db.commit()
    return count


def run_no_show_check() -> int:
    with SessionLocal() as db:
        return mark_no_shows(db)


def _transition(db, interview, expected_status, **changes):
    # Guard against concurrent joins, ends and no-show checks. Reload the winner.
    db.query(HumanInterview).filter_by(
        id=interview.id, status=expected_status,
    ).update(changes, synchronize_session=False)
    db.commit()
    db.refresh(interview)


def _check_status(interview):
    if interview.status == "cancelled":
        raise RoomError(409, "Interview was cancelled.", "INTERVIEW_CANCELLED")
    if interview.status == "no_show":
        raise RoomError(409, "Interview was marked as a no-show.", "INTERVIEW_NO_SHOW")
    if interview.status == "completed":
        raise RoomError(409, "Interview has ended.", "INTERVIEW_ENDED")


def _join_context(db, human_interview_id, user, interviewer):
    interview = get_interview_or_404(db, human_interview_id)
    role, name = resolve_room_participant(db, interview, user, interviewer)
    end, opens, closes = compute_window(interview)
    now = _utcnow()
    if now > closes and interview.status == "scheduled":
        _transition(db, interview, "scheduled", status="no_show")
    _check_status(interview)
    return interview, role, name, end, opens, closes, now


def get_join_info(db, human_interview_id, user, interviewer) -> RoomJoinInfo:
    interview, role, name, end, opens, closes, now = _join_context(
        db, human_interview_id, user, interviewer
    )
    is_open = interview.status == "in_progress" or now >= opens
    return RoomJoinInfo(
        human_interview_id=interview.id,
        join_state="open" if is_open else "not_open",
        role=role,
        display_name=name,
        purpose=interview.purpose,
        status=interview.status,
        scheduled_start=interview.scheduled_start,
        scheduled_end=end,
        join_opens_at=opens,
        join_closes_at=closes,
        server_time=now,
        room_name=interview.room_name if is_open else None,
        jitsi_domain=JITSI_DOMAIN if is_open else None,
        jitsi_config={
            "disableRecording": True,
            "disableLocalRecording": True,
            "liveStreamingEnabled": False,
        } if is_open else None,
    )


def _lifecycle(interview):
    return RoomLifecycleResponse(
        human_interview_id=interview.id,
        status=interview.status,
        started_at=interview.started_at,
        ended_at=interview.ended_at,
        feedback_due_at=interview.feedback_due_at,
    )


def start_room(db, human_interview_id, user, interviewer) -> RoomLifecycleResponse:
    interview, _, _, _, opens, _, now = _join_context(
        db, human_interview_id, user, interviewer
    )
    if interview.status == "scheduled":
        if now < opens:
            raise RoomError(409, "Join window is not open yet.", "JOIN_WINDOW_NOT_OPEN")
        _transition(db, interview, "scheduled", status="in_progress", started_at=now)
        _check_status(interview)
    return _lifecycle(interview)


def end_room(db, human_interview_id, user, interviewer) -> RoomLifecycleResponse:
    interview = get_interview_or_404(db, human_interview_id)
    role, _ = resolve_room_participant(db, interview, user, interviewer)
    if role != RoomRoleEnum.INTERVIEWER:
        raise RoomError(403, "Only the interviewer can end this interview.", "NOT_INTERVIEWER")
    if interview.status == "completed":
        return _lifecycle(interview)
    _check_status(interview)
    if interview.status == "scheduled":
        raise RoomError(409, "Interview has not started.", "INTERVIEW_NOT_STARTED")
    ended = interview.ended_at or _utcnow()
    due = ended + timedelta(hours=FEEDBACK_REMINDER_HOURS)
    _transition(
        db, interview, "in_progress", status="completed",
        ended_at=func.coalesce(HumanInterview.ended_at, ended),
        feedback_due_at=func.coalesce(HumanInterview.feedback_due_at, due),
    )
    if interview.status != "completed":
        _check_status(interview)
    return _lifecycle(interview)
