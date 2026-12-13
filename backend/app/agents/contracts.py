"""
Module 3 Shared Contracts & Enums.
Strictly defines the signatures, data schemas, and fixed vocabularies across Persons 1-5.
"""
from enum import Enum
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


# ============================================================================
# FIXED VOCABULARY (Exact spelling everywhere)
# ============================================================================

class ModeEnum(str, Enum):
    AI = "ai"
    HUMAN = "human"


class QuestionTypeEnum(str, Enum):
    TECHNICAL = "technical"
    BEHAVIORAL = "behavioral"


class DialogueActionEnum(str, Enum):
    FOLLOW_UP = "follow_up"
    NEXT = "next"
    REPEAT = "repeat"
    END = "end"


class ProbeTypeEnum(str, Enum):
    CLARIFY = "clarify"
    DEEPEN = "deepen"
    CHALLENGE = "challenge"
    SCENARIO = "scenario"
    VERIFY_RESUME = "verify_resume"


class InterviewStatusEnum(str, Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    FINISHED = "finished"


class FrontendStateEnum(str, Enum):
    SPEAKING = "speaking"
    LISTENING = "listening"
    PROCESSING = "processing"
    FOLLOW_UP_OR_NEXT = "follow_up_or_next"
    FINISHED = "finished"


# ============================================================================
# AGENT SCHEMAS (Stateless: Dict in, Dict out)
# ============================================================================

class QuestionItemSchema(BaseModel):
    """Person 2: generate_questions item (6-10 items)"""
    question_text: str
    based_on: Optional[str] = "job_description"
    type: QuestionTypeEnum = QuestionTypeEnum.TECHNICAL
    intent: Optional[str] = ""
    expected_points: List[str] = Field(default_factory=list)
    order_index: int


class DialogueDecisionSchema(BaseModel):
    """Person 2: decide_next return shape"""
    action: DialogueActionEnum
    probe_type: Optional[ProbeTypeEnum] = None
    ack: str = Field(description="Short natural acknowledgement, e.g. 'Okay, that makes sense.'")
    spoken_text: str = Field(description="What the AI says out loud next")


class TranscribeResultSchema(BaseModel):
    """Person 3: transcribe return shape"""
    transcript: str
    duration_sec: float
    language: str = "en"


class ContentEvaluationSchema(BaseModel):
    """Person 1: evaluate_content return shape (0.0 - 10.0)"""
    score: Optional[float] = Field(..., ge=0.0, le=10.0)
    reasoning: str


class CommunicationEvaluationSchema(BaseModel):
    """Person 1: evaluate_communication return shape (0.0 - 10.0)"""
    score: Optional[float] = Field(..., ge=0.0, le=10.0)
    notes: str


class SpeechEvaluationSchema(BaseModel):
    """Person 1: evaluate_speech return shape (descriptive metrics, not judgments)"""
    score: float = Field(..., ge=0.0, le=10.0)
    wpm: float
    filler_count: int
    pitch_variation: float


class VisualEvaluationSchema(BaseModel):
    """Person 1: evaluate_visual return shape (behavioral measurements only)"""
    score: float = Field(..., ge=0.0, le=10.0)
    eye_contact_pct: float
    posture_stability: Optional[float]
    gesture_frequency: Optional[float]


class ReportGenerationSchema(BaseModel):
    """Person 1: generate_report return shape"""
    overall_score: Optional[float] = Field(..., ge=0.0, le=10.0)
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    advice: str
