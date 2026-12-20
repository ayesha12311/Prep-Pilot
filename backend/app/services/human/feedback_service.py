"""Module 4 — Person 5 service: Interviewer Feedback draft autosave & submission.

Implements:
- Listing completed interviews awaiting submitted feedback for the interviewer.
- Loading draft or submitted feedback with strict interviewer ownership checks.
- Creating/overwriting feedback drafts (`status = "draft"`).
- Validating and submitting feedback (`status = "submitted"`, `submitted_at`),
  preventing duplicate submissions and triggering Person 1's report writer
  (`app.services.human.report_writer.write_human_report`).
"""
import logging
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import exists
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.human_interview import HumanFeedback, HumanInterview
from app.schemas.human_contracts import (
    FeedbackDraftRequest,
    FeedbackResponse,
    FeedbackStatusEnum,
    FeedbackSubmitRequest,
    HumanInterviewStatusEnum,
    HumanPurposeEnum,
    NextRoundEnum,
    PendingFeedbackItem,
)
from app.services.human.report_writer import HumanReportError, write_human_report

logger = logging.getLogger(__name__)

_VALID_NEXT_ROUND = {member.value for member in NextRoundEnum}


class HumanFeedbackError(Exception):
    """Domain error mapped to Module 4's {"error": ..., "code": ...} response."""

    def __init__(self, status_code: int, message: str, code: str):
        self.status_code = status_code
        self.message = message
        self.code = code
        super().__init__(message)


def _utc_now_naive() -> datetime:
    """Return current UTC timestamp as naive datetime matching SQLAlchemy DateTime columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _get_owned_interview(
    db: Session,
    human_interview_id: int,
    interviewer_id: int,
) -> HumanInterview:
    interview = (
        db.query(HumanInterview)
        .filter(HumanInterview.id == human_interview_id)
        .first()
    )
    if interview is None:
        raise HumanFeedbackError(
            status_code=404,
            message=f"Human interview {human_interview_id} not found.",
            code="HUMAN_INTERVIEW_NOT_FOUND",
        )
    if interview.interviewer_id != interviewer_id:
        raise HumanFeedbackError(
            status_code=403,
            message="You are not authorized to access feedback for this interview.",
            code="FORBIDDEN_INTERVIEWER",
        )
    return interview


def _ensure_completed(interview: HumanInterview) -> None:
    if interview.status != HumanInterviewStatusEnum.COMPLETED.value:
        raise HumanFeedbackError(
            status_code=400,
            message="Feedback can only be saved or submitted after the interview is completed.",
            code="INTERVIEW_NOT_COMPLETED",
        )


def _validate_rating(value: Optional[int], field_name: str, *, required: bool) -> Optional[int]:
    if value is None:
        if required:
            raise HumanFeedbackError(
                status_code=400,
                message=f"{field_name} is required.",
                code="VALIDATION_ERROR",
            )
        return None
    if not isinstance(value, int) or isinstance(value, bool) or value < 1 or value > 10:
        raise HumanFeedbackError(
            status_code=400,
            message=f"{field_name} must be an integer between 1 and 10.",
            code="INVALID_RATING",
        )
    return value


def _validate_next_round(value: Optional[NextRoundEnum | str], *, required: bool) -> Optional[str]:
    if value is None:
        if required:
            raise HumanFeedbackError(
                status_code=400,
                message="next_round is required.",
                code="VALIDATION_ERROR",
            )
        return None
    raw = value.value if isinstance(value, NextRoundEnum) else str(value)
    if raw not in _VALID_NEXT_ROUND:
        raise HumanFeedbackError(
            status_code=400,
            message="next_round must be exactly 'yes', 'no', or 'maybe'.",
            code="INVALID_NEXT_ROUND",
        )
    return raw


def _validate_required_text(value: Optional[str], field_name: str) -> str:
    if value is None or not str(value).strip():
        raise HumanFeedbackError(
            status_code=400,
            message=f"{field_name} is required and must not be blank.",
            code="VALIDATION_ERROR",
        )
    return str(value).strip()


def _to_feedback_response(feedback: HumanFeedback) -> FeedbackResponse:
    return FeedbackResponse(
        id=feedback.id,
        human_interview_id=feedback.human_interview_id,
        overall_rating=feedback.overall_rating,
        content_rating=feedback.content_rating,
        communication_rating=feedback.communication_rating,
        strengths=feedback.strengths,
        areas_to_improve=feedback.areas_to_improve,
        advice=feedback.advice,
        next_round=NextRoundEnum(feedback.next_round) if feedback.next_round else None,
        status=FeedbackStatusEnum(feedback.status),
        updated_at=feedback.updated_at,
        submitted_at=feedback.submitted_at,
    )


def list_pending_feedback(db: Session, interviewer_id: int) -> List[PendingFeedbackItem]:
    """Return completed interviews assigned to `interviewer_id` without submitted feedback."""
    has_submitted_feedback = exists().where(
        HumanFeedback.human_interview_id == HumanInterview.id,
        HumanFeedback.status == FeedbackStatusEnum.SUBMITTED.value,
    )

    interviews = (
        db.query(HumanInterview)
        .filter(
            HumanInterview.interviewer_id == interviewer_id,
            HumanInterview.status == HumanInterviewStatusEnum.COMPLETED.value,
            ~has_submitted_feedback,
        )
        .order_by(
            HumanInterview.feedback_due_at.asc().nulls_last(),
            HumanInterview.ended_at.asc().nulls_last(),
            HumanInterview.id.asc(),
        )
        .all()
    )

    items: List[PendingFeedbackItem] = []
    for interview in interviews:
        fb = interview.feedback
        fb_status = FeedbackStatusEnum(fb.status) if fb and fb.status else None
        items.append(
            PendingFeedbackItem(
                human_interview_id=interview.id,
                session_id=interview.session_id,
                purpose=HumanPurposeEnum(interview.purpose),
                scheduled_start=interview.scheduled_start,
                ended_at=interview.ended_at,
                feedback_due_at=interview.feedback_due_at,
                feedback_status=fb_status,
            )
        )
    return items


def get_feedback(
    db: Session,
    human_interview_id: int,
    interviewer_id: int,
) -> FeedbackResponse:
    """Load existing draft or submitted feedback for an interview assigned to `interviewer_id`."""
    _get_owned_interview(db, human_interview_id, interviewer_id)
    feedback = (
        db.query(HumanFeedback)
        .filter(HumanFeedback.human_interview_id == human_interview_id)
        .first()
    )
    if feedback is None:
        raise HumanFeedbackError(
            status_code=404,
            message=f"Feedback not found for human interview {human_interview_id}.",
            code="FEEDBACK_NOT_FOUND",
        )
    return _to_feedback_response(feedback)


def save_feedback_draft(
    db: Session,
    human_interview_id: int,
    interviewer_id: int,
    payload: FeedbackDraftRequest,
) -> FeedbackResponse:
    """Create or overwrite a draft feedback row (`status = "draft"`)."""
    interview = _get_owned_interview(db, human_interview_id, interviewer_id)
    _ensure_completed(interview)

    overall = _validate_rating(payload.overall_rating, "overall_rating", required=False)
    content = _validate_rating(payload.content_rating, "content_rating", required=False)
    communication = _validate_rating(payload.communication_rating, "communication_rating", required=False)
    next_round = _validate_next_round(payload.next_round, required=False)

    now = _utc_now_naive()
    feedback = (
        db.query(HumanFeedback)
        .filter(HumanFeedback.human_interview_id == human_interview_id)
        .first()
    )

    if feedback is not None and feedback.status == FeedbackStatusEnum.SUBMITTED.value:
        raise HumanFeedbackError(
            status_code=409,
            message="Feedback has already been submitted and cannot be edited.",
            code="FEEDBACK_ALREADY_SUBMITTED",
        )

    if feedback is None:
        feedback = HumanFeedback(
            human_interview_id=human_interview_id,
            status=FeedbackStatusEnum.DRAFT.value,
            updated_at=now,
        )
        db.add(feedback)

    feedback.overall_rating = overall
    feedback.content_rating = content
    feedback.communication_rating = communication
    feedback.strengths = payload.strengths
    feedback.areas_to_improve = payload.areas_to_improve
    feedback.advice = payload.advice
    feedback.next_round = next_round
    feedback.status = FeedbackStatusEnum.DRAFT.value
    feedback.updated_at = now
    feedback.submitted_at = None

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HumanFeedbackError(
            status_code=409,
            message="Feedback draft conflicted with an existing record. Please retry.",
            code="FEEDBACK_CONFLICT",
        ) from exc

    db.refresh(feedback)
    return _to_feedback_response(feedback)


def submit_feedback(
    db: Session,
    human_interview_id: int,
    interviewer_id: int,
    payload: FeedbackSubmitRequest,
) -> FeedbackResponse:
    """Validate, finalize feedback submission, and invoke Person 1's report writer."""
    interview = _get_owned_interview(db, human_interview_id, interviewer_id)
    _ensure_completed(interview)

    overall = _validate_rating(payload.overall_rating, "overall_rating", required=True)
    content = _validate_rating(payload.content_rating, "content_rating", required=True)
    communication = _validate_rating(payload.communication_rating, "communication_rating", required=True)
    strengths = _validate_required_text(payload.strengths, "strengths")
    areas_to_improve = _validate_required_text(payload.areas_to_improve, "areas_to_improve")
    advice = _validate_required_text(payload.advice, "advice")
    next_round = _validate_next_round(payload.next_round, required=True)

    now = _utc_now_naive()
    feedback = (
        db.query(HumanFeedback)
        .filter(HumanFeedback.human_interview_id == human_interview_id)
        .first()
    )

    if feedback is not None and feedback.status == FeedbackStatusEnum.SUBMITTED.value:
        raise HumanFeedbackError(
            status_code=409,
            message="Feedback has already been submitted for this interview.",
            code="FEEDBACK_ALREADY_SUBMITTED",
        )

    if feedback is None:
        feedback = HumanFeedback(
            human_interview_id=human_interview_id,
            status=FeedbackStatusEnum.SUBMITTED.value,
            updated_at=now,
            submitted_at=now,
        )
        db.add(feedback)

    feedback.overall_rating = overall
    feedback.content_rating = content
    feedback.communication_rating = communication
    feedback.strengths = strengths
    feedback.areas_to_improve = areas_to_improve
    feedback.advice = advice
    feedback.next_round = next_round
    feedback.status = FeedbackStatusEnum.SUBMITTED.value
    feedback.updated_at = now
    feedback.submitted_at = now

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HumanFeedbackError(
            status_code=409,
            message="Feedback has already been submitted for this interview.",
            code="FEEDBACK_ALREADY_SUBMITTED",
        ) from exc

    db.refresh(feedback)

    # Trigger Person 1's report writer after successful submission.
    # Passes `db=db` so it shares the active session (safe on SQLite & transactional tests).
    try:
        write_human_report(human_interview_id, db=db)
    except HumanReportError as exc:
        logger.error(
            "Report writer failed after feedback submission for interview %s: %s (%s)",
            human_interview_id,
            exc.message,
            exc.code,
        )
        raise HumanFeedbackError(
            status_code=exc.status_code,
            message=exc.message,
            code=exc.code,
        ) from exc
    except Exception:
        logger.exception(
            "Unexpected error calling write_human_report for interview %s",
            human_interview_id,
        )
        raise

    db.refresh(feedback)
    return _to_feedback_response(feedback)
