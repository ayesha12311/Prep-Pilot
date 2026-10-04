from pydantic import BaseModel, field_validator
from typing import Dict, List, Optional, Any
from datetime import datetime

class AptitudeResultCreate(BaseModel):
    # Evaluated submission format
    answers: Optional[Dict[str, str]] = None
    time_taken_seconds: Optional[int] = 0
    # Backward compatibility with legacy manual submission
    section_scores: Optional[Dict[str, float]] = None
    strengths: Optional[List[str]] = []
    weaknesses: Optional[List[str]] = []

class AptitudeResultResponse(BaseModel):
    id: int
    session_id: int
    section_scores: Dict[str, float]
    strengths: List[str]
    weaknesses: List[str]
    total_score: float
    total_questions: int = 0
    attempted_questions: int = 0
    unattempted_questions: int = 0
    correct_answers: int = 0
    incorrect_answers: int = 0
    accuracy: float = 0.0
    time_taken_seconds: int = 0
    category_scores: Optional[Dict[str, Any]] = None
    answers_summary: Optional[List[Dict[str, Any]]] = None
    completed_at: datetime

    class Config:
        from_attributes = True


class AptitudeHistoryResponse(BaseModel):
    session_id: int
    total_attempts: int
    attempts: List[AptitudeResultResponse]


# --- APTITUDE QUESTION SCHEMAS ---

class AptitudeQuestionCreate(BaseModel):
    question: str
    options: List[str]
    correct_answer: str
    category: str
    difficulty: str
    role_tags: Optional[List[str]] = []
    explanation: Optional[str] = None

    @field_validator("question")
    @classmethod
    def validate_question(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("question cannot be empty")
        return v.strip()

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("category cannot be empty")
        return v.strip()

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, v: str) -> str:
        formatted = v.strip().capitalize()
        if formatted not in ["Easy", "Medium", "Hard"]:
            raise ValueError("difficulty must be Easy, Medium, or Hard")
        return formatted

    @field_validator("options")
    @classmethod
    def validate_options(cls, v: List[str]) -> List[str]:
        if not v or len(v) < 2:
            raise ValueError("options must contain at least 2 choices")
        return [opt.strip() for opt in v if opt.strip()]

    @field_validator("correct_answer")
    @classmethod
    def validate_correct_answer(cls, v: str, info) -> str:
        ans = v.strip()
        options = info.data.get("options")
        if options and ans not in options:
            raise ValueError(f"correct_answer '{ans}' must be one of the provided options: {options}")
        return ans


class AptitudeQuestionUpdate(BaseModel):
    question: Optional[str] = None
    options: Optional[List[str]] = None
    correct_answer: Optional[str] = None
    category: Optional[str] = None
    difficulty: Optional[str] = None
    role_tags: Optional[List[str]] = None
    explanation: Optional[str] = None

    @field_validator("question")
    @classmethod
    def validate_question(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            if not v.strip():
                raise ValueError("question cannot be empty")
            return v.strip()
        return v

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            if not v.strip():
                raise ValueError("category cannot be empty")
            return v.strip()
        return v

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            formatted = v.strip().capitalize()
            if formatted not in ["Easy", "Medium", "Hard"]:
                raise ValueError("difficulty must be Easy, Medium, or Hard")
            return formatted
        return v


class AptitudeQuestionResponse(BaseModel):
    id: int
    question: str
    options: List[str]
    correct_answer: str
    category: str
    difficulty: str
    role_tags: List[str] = []
    explanation: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class StudentQuestionResponse(BaseModel):
    id: int
    question: str
    options: List[str]
    category: str
    difficulty: str
    role_tags: List[str] = []
    explanation: Optional[str] = None

    class Config:
        from_attributes = True


# --- MEMBER 2: TEST ENGINE & JD SELECTION SCHEMAS ---

class AptitudeTestStartRequest(BaseModel):
    session_id: int = 1
    num_questions: int = 10
    difficulty: str = "All"
    duration_minutes: int = 10
    force_new: bool = False


class AptitudeTestSessionResponse(BaseModel):
    test_session_id: int
    session_id: int
    target_role: Optional[str] = None
    difficulty: str
    questions: List[StudentQuestionResponse]
    user_answers: Dict[str, str] = {}
    duration_seconds: int
    deadline: datetime
    server_now: datetime
    status: str
    remaining_seconds: int

    class Config:
        from_attributes = True


class AptitudeTestSubmitRequest(BaseModel):
    answers: Dict[str, str] = {}


class AptitudeQuestionReviewItem(BaseModel):
    id: int
    question: str
    options: List[str]
    user_answer: Optional[str] = None
    correct_answer: str
    is_correct: bool
    category: str
    difficulty: str
    explanation: Optional[str] = None
    question_id: Optional[Any] = None
    question_text: Optional[str] = None
    selected_option: Optional[str] = None
    correct_option: Optional[str] = None
    status: Optional[str] = None


class AptitudeTestResultResponse(BaseModel):
    test_session_id: int
    session_id: int
    total_score: float
    percentage: float
    correct_count: int
    total_questions: int
    section_scores: Dict[str, float]
    strengths: List[str]
    weaknesses: List[str]
    status: str
    submitted_at: datetime
    question_review: List[AptitudeQuestionReviewItem] = []

    class Config:
        from_attributes = True
