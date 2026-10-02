"""
Practice / retry logic for the Aptitude module (Member 4).

    start_practice(db, session_id, category, count, difficulty, role, jd_text) -> list[dict]
    submit_answer(db, session_id, question_id, selected_answer, time_taken_seconds, mode) -> dict
    get_retry_questions(db, session_id, category, limit)  -> list[dict]
    get_records(db, session_id)                           -> list[AnswerRecord]
    get_analysis(db, session_id)                          -> PerformanceAnalysis
    start_weak_practice(db, session_id, count_per_category, role, jd_text) -> dict
"""
import random
from typing import List, Optional

from sqlalchemy.orm import Session

from app.models.practice_attempt import PracticeAttempt
from app.schemas.aptitude_questions import AnswerRecord
from app.services.llm_question_service import (
    _question_model,
    ensure_questions,
    get_or_generate_explanation,
)
from app.services.question_validator import normalize_text
from app.services.recommendation_service import PerformanceAnalysis, analyze_records

MAX_WEAK_CATEGORIES = 3


def student_view(q, shuffle: bool = False) -> dict:
    """Question as the student sees it: NO correct_answer, NO explanation."""
    options = list(q.options or [])
    if shuffle:
        random.shuffle(options)
    return {
        "id": q.id,
        "question": q.question,
        "options": options,
        "category": q.category,
        "difficulty": q.difficulty,
    }


def start_practice(
    db: Session,
    session_id: int,
    category: str,
    count: int = 5,
    difficulty: Optional[str] = None,
    role: Optional[str] = None,
    jd_text: str = "",
) -> List[dict]:
    rows = ensure_questions(db, category, count, difficulty, role, jd_text)
    return [student_view(q) for q in rows]


def submit_answer(
    db: Session,
    session_id: int,
    question_id: int,
    selected_answer: str,
    time_taken_seconds: Optional[int] = None,
    mode: str = "practice",
) -> dict:
    Q = _question_model()
    q = db.get(Q, question_id)
    if q is None:
        raise LookupError(f"Question {question_id} not found")

    chosen = (selected_answer or "").strip()
    is_correct = normalize_text(chosen) == normalize_text(q.correct_answer)

    db.add(PracticeAttempt(
        session_id=session_id,
        question_id=q.id,
        category=q.category,
        difficulty=q.difficulty or "Medium",
        selected_answer=chosen[:500],
        is_correct=is_correct,
        time_taken_seconds=time_taken_seconds,
        mode=mode if mode in ("practice", "retry") else "practice",
    ))
    db.commit()

    # LLM explanation only when it is needed: a wrong answer with no stored explanation
    if is_correct and not (q.explanation and q.explanation.strip()):
        explanation = None
    else:
        explanation = get_or_generate_explanation(db, q)

    return {
        "question_id": q.id,
        "is_correct": is_correct,
        "correct_answer": q.correct_answer,
        "explanation": explanation,
    }


def _attempts(db: Session, session_id: int) -> List[PracticeAttempt]:
    return (
        db.query(PracticeAttempt)
        .filter(PracticeAttempt.session_id == session_id)
        .order_by(PracticeAttempt.id)
        .all()
    )


def get_retry_questions(
    db: Session,
    session_id: int,
    category: Optional[str] = None,
    limit: int = 10,
) -> List[dict]:
    """Questions whose most recent attempt was wrong (most recently missed first)."""
    latest = {}
    for a in _attempts(db, session_id):
        latest[a.question_id] = a  # later attempts overwrite earlier ones

    wrong = [
        a for a in latest.values()
        if not a.is_correct and (not category or a.category.lower() == category.strip().lower())
    ]
    wrong.sort(key=lambda a: a.id, reverse=True)
    ids = [a.question_id for a in wrong[:limit]]
    if not ids:
        return []

    Q = _question_model()
    by_id = {q.id: q for q in db.query(Q).filter(Q.id.in_(ids)).all()}
    return [student_view(by_id[i], shuffle=True) for i in ids if i in by_id]


def get_records(db: Session, session_id: int) -> List[AnswerRecord]:
    return [
        AnswerRecord(
            question_id=a.question_id,
            category=a.category,
            difficulty=a.difficulty or "Medium",
            is_correct=a.is_correct,
            time_taken_seconds=a.time_taken_seconds,
        )
        for a in _attempts(db, session_id)
    ]


def get_analysis(db: Session, session_id: int) -> PerformanceAnalysis:
    return analyze_records(get_records(db, session_id))


def start_weak_practice(
    db: Session,
    session_id: int,
    count_per_category: int = 3,
    role: Optional[str] = None,
    jd_text: str = "",
) -> dict:
    """Detect weak categories from past practice and fetch fresh questions for them."""
    analysis = get_analysis(db, session_id)
    questions: List[dict] = []
    for cat in analysis.weak_categories[:MAX_WEAK_CATEGORIES]:
        rows = ensure_questions(db, cat, count_per_category, None, role, jd_text)
        questions += [student_view(q) for q in rows]
    return {
        "weak_categories": analysis.weak_categories,
        "recommendations": [r.model_dump() for r in analysis.recommendations],
        "questions": questions,
    }