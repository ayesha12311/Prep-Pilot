from pydantic import BaseModel
from typing import Dict, List, Optional, Any
from datetime import datetime

class AptitudeQuestionResponse(BaseModel):
    id: str
    category: str
    question_text: str
    options: Dict[str, str]

class AptitudeResultCreate(BaseModel):
    # Evaluated submission format
    answers: Optional[Dict[str, str]] = None
    time_taken_seconds: Optional[int] = 0
    # Backward compatibility with legacy manual submission
    section_scores: Optional[Dict[str, float]] = None
    strengths: Optional[List[str]] = None
    weaknesses: Optional[List[str]] = None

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
