"""Module 4 — Person 5 schemas: Interviewer Feedback & Reminder Job.

Reuses shared vocabulary and DTO contracts from `app.schemas.human_contracts`
owned by Person 1. Adds strict integer validation subclasses for feedback
request payloads (rejecting booleans/floats) and a summary DTO for the
48-hour feedback reminder job.
"""
from datetime import datetime
from typing import Annotated, List, Optional

from pydantic import BaseModel, Field

from app.schemas.human_contracts import (
    FeedbackDraftRequest,
    FeedbackResponse,
    FeedbackStatusEnum,
    FeedbackSubmitRequest,
    HumanAPIError,
    HumanInterviewStatusEnum,
    HumanPurposeEnum,
    NextRoundEnum,
    PendingFeedbackItem,
    human_api_error,
)

StrictRating = Annotated[int, Field(strict=True, ge=1, le=10)]


class FeedbackDraftPayload(FeedbackDraftRequest):
    """Draft feedback payload enforcing strict integer ratings (1-10)."""

    overall_rating: Optional[StrictRating] = None
    content_rating: Optional[StrictRating] = None
    communication_rating: Optional[StrictRating] = None


class FeedbackSubmitPayload(FeedbackSubmitRequest):
    """Final feedback submission payload enforcing strict integer ratings (1-10)."""

    overall_rating: StrictRating
    content_rating: StrictRating
    communication_rating: StrictRating


class ReminderJobResult(BaseModel):
    """Structured outcome returned by one run of the overdue feedback reminder job."""

    checked_at: datetime
    skipped_overlapping: bool = False
    eligible_count: int = 0
    sent_count: int = 0
    failed_count: int = 0
    sent_interview_ids: List[int] = Field(default_factory=list)
    failed_interview_ids: List[int] = Field(default_factory=list)


__all__ = [
    "FeedbackDraftPayload",
    "FeedbackDraftRequest",
    "FeedbackResponse",
    "FeedbackStatusEnum",
    "FeedbackSubmitPayload",
    "FeedbackSubmitRequest",
    "HumanAPIError",
    "HumanInterviewStatusEnum",
    "HumanPurposeEnum",
    "NextRoundEnum",
    "PendingFeedbackItem",
    "ReminderJobResult",
    "StrictRating",
    "human_api_error",
]
