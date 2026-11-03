from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
from datetime import datetime


# ============================================================================
# SHARED ERROR SCHEMA
# ============================================================================

class APIErrorResponse(BaseModel):
    error: str
    code: str


# ============================================================================
# MODULE 3 (AI BOT INTERVIEW) SCHEMAS
# ============================================================================

class InterviewStartRequest(BaseModel):
    camera_opt_in: bool = False


class InterviewStartResponse(BaseModel):
    interview_id: int
    session_id: int
    mode: str = "ai"
    camera_opt_in: bool
    status: str
    questions_count: int
    message: str = "Interview session initialized successfully."


class QuestionResponse(BaseModel):
    id: int
    interview_id: int
    question_text: str
    based_on: Optional[str] = None
    type: str
    intent: Optional[str] = None
    expected_points: List[str] = Field(default_factory=list)
    order_index: int

    model_config = ConfigDict(from_attributes=True)


class TranscribeResponse(BaseModel):
    transcript: str
    duration_sec: float
    language: str


class AnswerSubmitResponse(BaseModel):
    transcript: str
    action: str
    ack: str
    spoken_text: str
    question_id: int
    probe_type: Optional[str] = None


class InterviewFinishResponse(BaseModel):
    interview_id: int
    session_id: int
    status: str
    report_id: Optional[int] = None
    overall_score: Optional[float] = None
    message: str


class QuestionDetailReport(BaseModel):
    question_id: int
    question_text: str
    order_index: int
    type: str
    answer: Optional[str] = None
    content_score: Optional[float] = None
    content_reasoning: Optional[str] = None
    comm_score: Optional[float] = None
    comm_notes: Optional[str] = None
    speech_metrics: Optional[Dict[str, Any]] = None
    visual_metrics: Optional[Dict[str, Any]] = None
    follow_ups: List[Dict[str, Any]] = Field(default_factory=list)


class InterviewReportResponse(BaseModel):
    id: int
    session_id: int
    interview_id: Optional[int] = None
    mode: str = "ai"
    status: str = "finished"
    overall_score: Optional[float] = None
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    advice: Optional[str] = None
    speech_score: Optional[float] = None
    visual_score: Optional[float] = None
    per_question: Optional[List[Dict[str, Any]]] = Field(default_factory=list)
    completed_at: Optional[datetime] = None

    # Backward compatibility fields for legacy submit/dashboard
    content_score: Optional[float] = 0.0
    communication_score: Optional[float] = 0.0
    delivery_score: Optional[float] = 0.0
    total_score: Optional[float] = 0.0
    feedback: Optional[str] = ""
    suggestions: Optional[List[str]] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# LEGACY & HUMAN INTERVIEW SCHEMAS (Preserved for compatibility)
# ============================================================================

class InterviewReportCreate(BaseModel):
    mode: str = "AI"  # "AI" or "Human"
    content_score: float
    communication_score: float
    delivery_score: float
    feedback: Optional[str] = ""
    suggestions: Optional[List[str]] = Field(default_factory=list)


class SlotBookingRequest(BaseModel):
    slot_id: int
