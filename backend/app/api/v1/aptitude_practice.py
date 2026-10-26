"""
Practice / retry / analysis endpoints for the Aptitude module (Member 4).
All routes live under /api/v1/aptitude/practice/...
"""
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_owned_session, owned_session_or_404
from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.user import User
from app.services import practice_service
from app.services.llm_question_service import QuestionModelMissing, UnknownCategory
from app.services.llm_service import LLMError
from app.services.recommendation_service import PerformanceAnalysis

router = APIRouter(prefix="/aptitude/practice", tags=["Aptitude Practice"])


# ---------- request models ----------
class StartPracticeRequest(BaseModel):
    session_id: int
    category: str = Field(..., min_length=1)
    count: int = Field(5, ge=1, le=20)
    difficulty: Optional[str] = None
    role: Optional[str] = None
    jd_text: str = ""


class SubmitAnswerRequest(BaseModel):
    session_id: int
    question_id: int
    selected_answer: str
    time_taken_seconds: Optional[int] = Field(None, ge=0)
    mode: Literal["practice", "retry"] = "practice"


class WeakPracticeRequest(BaseModel):
    session_id: int
    count_per_category: int = Field(3, ge=1, le=10)
    role: Optional[str] = None
    jd_text: str = ""


# ---------- response models ----------
class StudentQuestion(BaseModel):
    """Question as the student sees it (no correct answer, no explanation)."""
    id: int
    question: str
    options: List[str]
    category: str
    difficulty: Optional[str] = None


class AnswerResult(BaseModel):
    question_id: int
    is_correct: bool
    correct_answer: str
    explanation: Optional[str] = None


class WeakPracticeResponse(BaseModel):
    weak_categories: List[str]
    recommendations: List[dict]
    questions: List[StudentQuestion]


# ---------- endpoints ----------
@router.post("/start", response_model=List[StudentQuestion])
def start_practice(body: StartPracticeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned_session_or_404(db, user, body.session_id)
    try:
        return practice_service.start_practice(
            db, body.session_id, body.category, body.count,
            body.difficulty, body.role, body.jd_text,
        )
    except UnknownCategory as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")
    except LLMError as exc:
        raise HTTPException(status_code=503, detail=f"Question generation unavailable: {exc}")


@router.post("/answer", response_model=AnswerResult)
def submit_answer(body: SubmitAnswerRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned_session_or_404(db, user, body.session_id)
    try:
        return practice_service.submit_answer(
            db, body.session_id, body.question_id, body.selected_answer,
            body.time_taken_seconds, body.mode,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except LLMError:
        # The answer is already saved; only the explanation failed.
        raise HTTPException(status_code=503, detail="Answer saved, but the explanation service is unavailable.")
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")


@router.get("/retry/{session_id}", response_model=List[StudentQuestion])
def get_retry_questions(
    session_id: int,
    _owned: CandidateSession = Depends(get_owned_session),
    category: Optional[str] = None,
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    try:
        return practice_service.get_retry_questions(db, session_id, category, limit)
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")


@router.get("/analysis/{session_id}", response_model=PerformanceAnalysis)
def get_analysis(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    return practice_service.get_analysis(db, session_id)


@router.post("/weak", response_model=WeakPracticeResponse)
def start_weak_practice(body: WeakPracticeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned_session_or_404(db, user, body.session_id)
    try:
        return practice_service.start_weak_practice(
            db, body.session_id, body.count_per_category, body.role, body.jd_text,
        )
    except UnknownCategory as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except QuestionModelMissing as exc:
        raise HTTPException(status_code=503, detail=f"Question bank unavailable: {exc}")
    except LLMError as exc:
        raise HTTPException(status_code=503, detail=f"Question generation unavailable: {exc}")