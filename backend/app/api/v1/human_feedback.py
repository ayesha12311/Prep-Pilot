"""Module 4 — Person 5 router: Interviewer Feedback.

Pre-registered by Person 1 in `app/api/router.py`. Serves:
- GET  /api/v1/interview/human/interviewer/feedback/pending
- GET  /api/v1/interview/human/interviewer/feedback/{human_interview_id}
- PUT  /api/v1/interview/human/interviewer/feedback/{human_interview_id}
- POST /api/v1/interview/human/interviewer/feedback/{human_interview_id}/submit
"""
from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.human_feedback import (
    FeedbackDraftPayload,
    FeedbackResponse,
    FeedbackSubmitPayload,
    HumanAPIError,
    PendingFeedbackItem,
    human_api_error,
)
from app.services.human import feedback_service
from app.services.human.feedback_service import HumanFeedbackError
from app.services.human.stubs import get_current_interviewer

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Feedback"])


def _handle_error(exc: HumanFeedbackError):
    return human_api_error(
        status_code=exc.status_code,
        message=exc.message,
        code=exc.code,
    )


@router.get(
    "/interviewer/feedback/pending",
    response_model=List[PendingFeedbackItem],
)
def list_pending_feedback(
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """List completed interviews awaiting submitted feedback for the current interviewer."""
    return feedback_service.list_pending_feedback(
        db=db,
        interviewer_id=interviewer["interviewer_id"],
    )


@router.get(
    "/interviewer/feedback/{human_interview_id}",
    response_model=FeedbackResponse,
    responses={403: {"model": HumanAPIError}, 404: {"model": HumanAPIError}},
)
def get_human_feedback(
    human_interview_id: int,
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """Load existing draft or submitted feedback for an assigned interview."""
    try:
        return feedback_service.get_feedback(
            db=db,
            human_interview_id=human_interview_id,
            interviewer_id=interviewer["interviewer_id"],
        )
    except HumanFeedbackError as exc:
        return _handle_error(exc)


@router.put(
    "/interviewer/feedback/{human_interview_id}",
    response_model=FeedbackResponse,
    responses={
        400: {"model": HumanAPIError},
        403: {"model": HumanAPIError},
        404: {"model": HumanAPIError},
        409: {"model": HumanAPIError},
    },
)
def save_human_feedback_draft(
    human_interview_id: int,
    payload: FeedbackDraftPayload,
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """Create or overwrite a feedback draft (`status = "draft"`)."""
    try:
        return feedback_service.save_feedback_draft(
            db=db,
            human_interview_id=human_interview_id,
            interviewer_id=interviewer["interviewer_id"],
            payload=payload,
        )
    except HumanFeedbackError as exc:
        return _handle_error(exc)


@router.post(
    "/interviewer/feedback/{human_interview_id}/submit",
    response_model=FeedbackResponse,
    responses={
        400: {"model": HumanAPIError},
        403: {"model": HumanAPIError},
        404: {"model": HumanAPIError},
        409: {"model": HumanAPIError},
    },
)
def submit_human_feedback(
    human_interview_id: int,
    payload: FeedbackSubmitPayload,
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """Validate, submit feedback, and trigger Person 1's report writer."""
    try:
        return feedback_service.submit_feedback(
            db=db,
            human_interview_id=human_interview_id,
            interviewer_id=interviewer["interviewer_id"],
            payload=payload,
        )
    except HumanFeedbackError as exc:
        return _handle_error(exc)
