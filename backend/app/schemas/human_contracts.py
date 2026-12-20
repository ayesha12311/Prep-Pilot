"""Module 4 (Human Interview) shared vocabulary, DTOs, and error contracts.

Owned by Person 1. Any change to shared names, values, or formats must go
through a contracts PR first so Persons 2-5 stay unblocked and compatible.
"""
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator


# ============================================================================
# FIXED VOCABULARY (exact spelling per module4_work_split.pdf Part 2)
# ============================================================================

class HumanModeEnum(str, Enum):
    HUMAN = "human"


class HumanPurposeEnum(str, Enum):
    PRACTICE = "practice"
    ACTUAL = "actual"


class SlotStatusEnum(str, Enum):
    OPEN = "open"
    BOOKED = "booked"
    CANCELLED = "cancelled"


class HumanInterviewStatusEnum(str, Enum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


class FeedbackStatusEnum(str, Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"


class NextRoundEnum(str, Enum):
    YES = "yes"
    NO = "no"
    MAYBE = "maybe"


class RoomRoleEnum(str, Enum):
    CANDIDATE = "candidate"
    INTERVIEWER = "interviewer"


# ============================================================================
# SHARED ERROR CONTRACT
# ============================================================================

class HumanAPIError(BaseModel):
    error: str
    code: str


def human_api_error(status_code: int, message: str, code: str) -> JSONResponse:
    """Return consistent Module 4 JSON error responses: {"error": ..., "code": ...}."""
    return JSONResponse(
        status_code=status_code,
        content={"error": message, "code": code},
    )


# ============================================================================
# SHARED IDENTITY & FEATURE DTOS
# ============================================================================

class InterviewerIdentity(BaseModel):
    interviewer_id: int
    name: str
    email: str


class SlotCreateRequest(BaseModel):
    start_time: datetime
    duration_minutes: Optional[int] = Field(default=None, ge=15, le=180)


class SlotResponse(BaseModel):
    slot_id: int
    interviewer_id: int
    start_time: datetime
    end_time: datetime
    status: SlotStatusEnum
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BookSlotRequest(BaseModel):
    slot_id: int
    purpose: HumanPurposeEnum


class HumanBookingResponse(BaseModel):
    human_interview_id: int
    session_id: int
    slot_id: int
    interviewer_id: int
    purpose: HumanPurposeEnum
    room_name: str
    status: HumanInterviewStatusEnum
    scheduled_start: datetime
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    feedback_due_at: Optional[datetime] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class RoomJoinResponse(BaseModel):
    human_interview_id: int
    room_name: str
    jitsi_domain: str
    role: RoomRoleEnum
    display_name: str
    status: HumanInterviewStatusEnum
    scheduled_start: datetime
    jitsi_config: Dict[str, Any] = Field(default_factory=dict)


class RoomLifecycleResponse(BaseModel):
    human_interview_id: int
    status: HumanInterviewStatusEnum
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    feedback_due_at: Optional[datetime] = None


class FeedbackDraftRequest(BaseModel):
    overall_rating: Optional[int] = Field(default=None, ge=1, le=10)
    content_rating: Optional[int] = Field(default=None, ge=1, le=10)
    communication_rating: Optional[int] = Field(default=None, ge=1, le=10)
    strengths: Optional[str] = None
    areas_to_improve: Optional[str] = None
    advice: Optional[str] = None
    next_round: Optional[NextRoundEnum] = None


class FeedbackSubmitRequest(BaseModel):
    overall_rating: int = Field(..., ge=1, le=10)
    content_rating: int = Field(..., ge=1, le=10)
    communication_rating: int = Field(..., ge=1, le=10)
    strengths: str = Field(..., min_length=1)
    areas_to_improve: str = Field(..., min_length=1)
    advice: str = Field(..., min_length=1)
    next_round: NextRoundEnum

    @field_validator("strengths", "areas_to_improve", "advice")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field must not be blank.")
        return stripped


class FeedbackResponse(BaseModel):
    id: int
    human_interview_id: int
    overall_rating: Optional[int] = Field(default=None, ge=1, le=10)
    content_rating: Optional[int] = Field(default=None, ge=1, le=10)
    communication_rating: Optional[int] = Field(default=None, ge=1, le=10)
    strengths: Optional[str] = None
    areas_to_improve: Optional[str] = None
    advice: Optional[str] = None
    next_round: Optional[NextRoundEnum] = None
    status: FeedbackStatusEnum
    updated_at: datetime
    submitted_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PendingFeedbackItem(BaseModel):
    human_interview_id: int
    session_id: int
    purpose: HumanPurposeEnum
    scheduled_start: datetime
    ended_at: Optional[datetime] = None
    feedback_due_at: Optional[datetime] = None
    feedback_status: Optional[FeedbackStatusEnum] = None


class HumanFeedbackSummary(BaseModel):
    human_interview_id: int
    content_rating: int = Field(..., ge=1, le=10)
    communication_rating: int = Field(..., ge=1, le=10)
    next_round: NextRoundEnum
    purpose: HumanPurposeEnum


class HumanReportResponse(BaseModel):
    id: Optional[int] = None
    session_id: int
    human_interview_id: Optional[int] = None
    mode: HumanModeEnum = HumanModeEnum.HUMAN
    status: str  # "pending" | "completed"
    interview_status: Optional[HumanInterviewStatusEnum] = None
    purpose: Optional[HumanPurposeEnum] = None
    overall_score: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    content_rating: Optional[int] = Field(default=None, ge=1, le=10)
    communication_rating: Optional[int] = Field(default=None, ge=1, le=10)
    next_round: Optional[NextRoundEnum] = None
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    advice: Optional[str] = None
    speech_score: Optional[float] = None
    visual_score: Optional[float] = None
    human_feedback_json: Optional[Dict[str, Any]] = None
    candidate_name: Optional[str] = None
    target_role: Optional[str] = None
    scheduled_start: Optional[datetime] = None
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration_seconds: Optional[int] = None
    completed_at: Optional[datetime] = None
    message: Optional[str] = None
