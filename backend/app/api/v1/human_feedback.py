"""Module 4 — Person 5 placeholder router: Interviewer Feedback & Reminders.

Pre-registered by Person 1 in the Phase 1 Contracts PR so Person 5 can build
feedback draft autosave, submission, and 48h reminder jobs without editing
router.py or main.py.
"""
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends

from app.schemas.human_contracts import (
    FeedbackDraftRequest,
    FeedbackResponse,
    FeedbackStatusEnum,
    FeedbackSubmitRequest,
    HumanAPIError,
    PendingFeedbackItem,
)
from app.services.human.stubs import get_current_interviewer

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Feedback"])


@router.get("/interviewer/feedback/pending", response_model=List[PendingFeedbackItem])
def list_pending_feedback(
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: list completed interviews awaiting submitted feedback."""
    _ = interviewer
    return []


@router.get(
    "/interviewer/feedback/{human_interview_id}",
    response_model=FeedbackResponse,
    responses={403: {"model": HumanAPIError}, 404: {"model": HumanAPIError}},
)
def get_human_feedback(
    human_interview_id: int,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: load draft or submitted feedback for an interview."""
    _ = interviewer
    return FeedbackResponse(
        id=0,
        human_interview_id=human_interview_id,
        status=FeedbackStatusEnum.DRAFT,
        updated_at=datetime.now(timezone.utc),
    )


@router.put(
    "/interviewer/feedback/{human_interview_id}",
    response_model=FeedbackResponse,
    responses={
        403: {"model": HumanAPIError},
        404: {"model": HumanAPIError},
        409: {"model": HumanAPIError},
    },
)
def save_human_feedback_draft(
    human_interview_id: int,
    payload: FeedbackDraftRequest,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: autosave feedback draft."""
    _ = interviewer
    return FeedbackResponse(
        id=0,
        human_interview_id=human_interview_id,
        overall_rating=payload.overall_rating,
        content_rating=payload.content_rating,
        communication_rating=payload.communication_rating,
        strengths=payload.strengths,
        areas_to_improve=payload.areas_to_improve,
        advice=payload.advice,
        next_round=payload.next_round,
        status=FeedbackStatusEnum.DRAFT,
        updated_at=datetime.now(timezone.utc),
    )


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
    payload: FeedbackSubmitRequest,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: validate, mark submitted, and trigger report_writer.write_human_report."""
    _ = interviewer
    now = datetime.now(timezone.utc)
    return FeedbackResponse(
        id=0,
        human_interview_id=human_interview_id,
        overall_rating=payload.overall_rating,
        content_rating=payload.content_rating,
        communication_rating=payload.communication_rating,
        strengths=payload.strengths,
        areas_to_improve=payload.areas_to_improve,
        advice=payload.advice,
        next_round=payload.next_round,
        status=FeedbackStatusEnum.SUBMITTED,
        updated_at=now,
        submitted_at=now,
    )
