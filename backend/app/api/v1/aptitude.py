import random
from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.aptitude_result import AptitudeResult
from app.models.aptitude_question import AptitudeQuestion
from app.schemas.aptitude import (
    AptitudeResultCreate,
    AptitudeResultResponse,
    AptitudeQuestionCreate,
    AptitudeQuestionUpdate,
    AptitudeQuestionResponse,
    StudentQuestionResponse,
)

router = APIRouter(prefix="/aptitude", tags=["Aptitude Test"])


# --- EXISTING APTITUDE RESULT ROUTES ---

@router.post("/submit/{session_id}", response_model=AptitudeResultResponse)
def submit_aptitude_test(session_id: int, result_in: AptitudeResultCreate, db: Session = Depends(get_db)):
    scores = result_in.section_scores
    total = sum(scores.values()) / max(len(scores), 1)

    aptitude_record = AptitudeResult(
        session_id=session_id,
        section_scores=scores,
        strengths=result_in.strengths or ["Technical Problem Solving"],
        weaknesses=result_in.weaknesses or ["Time Management"],
        total_score=round(total, 2)
    )
    db.add(aptitude_record)
    db.commit()
    db.refresh(aptitude_record)

    return AptitudeResultResponse.model_validate(aptitude_record)


@router.get("/report/{session_id}", response_model=AptitudeResultResponse)
def get_aptitude_report(session_id: int, db: Session = Depends(get_db)):
    result = db.query(AptitudeResult).filter(AptitudeResult.session_id == session_id).order_by(AptitudeResult.completed_at.desc()).first()
    if not result:
        raise HTTPException(status_code=404, detail="Aptitude test result not found for this session.")
    return AptitudeResultResponse.model_validate(result)


# --- NEW APTITUDE QUESTION BANK ROUTES ---

@router.post("/questions", response_model=AptitudeQuestionResponse, status_code=status.HTTP_201_CREATED)
def create_question(question_in: AptitudeQuestionCreate, db: Session = Depends(get_db)):
    db_question = AptitudeQuestion(
        question=question_in.question,
        options=question_in.options,
        correct_answer=question_in.correct_answer,
        category=question_in.category,
        difficulty=question_in.difficulty,
        role_tags=question_in.role_tags or [],
        explanation=question_in.explanation,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow()
    )
    db.add(db_question)
    db.commit()
    db.refresh(db_question)
    return db_question


@router.get("/questions", response_model=List[AptitudeQuestionResponse])
def get_all_questions(
    category: Optional[str] = None,
    difficulty: Optional[str] = None,
    role: Optional[str] = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db)
):
    query = db.query(AptitudeQuestion)

    if category:
        query = query.filter(AptitudeQuestion.category.ilike(category.strip()))
    if difficulty:
        query = query.filter(AptitudeQuestion.difficulty.ilike(difficulty.strip()))

    questions = query.all()

    if role:
        target_role = role.strip().lower()
        questions = [
            q for q in questions
            if q.role_tags and any(target_role in tag.lower() for tag in q.role_tags)
        ]

    # Apply pagination
    paginated = questions[offset : offset + limit]
    return paginated


@router.get("/questions/random", response_model=List[StudentQuestionResponse])
def get_random_questions(
    category: Optional[str] = None,
    difficulty: Optional[str] = None,
    role: Optional[str] = None,
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db)
):
    query = db.query(AptitudeQuestion)

    if category and category.lower() != "all":
        query = query.filter(AptitudeQuestion.category.ilike(category.strip()))
    if difficulty and difficulty.lower() != "all":
        query = query.filter(AptitudeQuestion.difficulty.ilike(difficulty.strip()))

    questions = query.all()

    if role and role.lower() != "all":
        target_role = role.strip().lower()
        questions = [
            q for q in questions
            if q.role_tags and any(target_role in tag.lower() for tag in q.role_tags)
        ]

    if not questions:
        return []

    sample_size = min(limit, len(questions))
    selected = random.sample(questions, sample_size)
    return selected


@router.get("/questions/{question_id}", response_model=AptitudeQuestionResponse)
def get_question_by_id(question_id: int, db: Session = Depends(get_db)):
    question = db.query(AptitudeQuestion).filter(AptitudeQuestion.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    return question


@router.put("/questions/{question_id}", response_model=AptitudeQuestionResponse)
def update_question(
    question_id: int,
    question_in: AptitudeQuestionUpdate,
    db: Session = Depends(get_db)
):
    question = db.query(AptitudeQuestion).filter(AptitudeQuestion.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    update_data = question_in.model_dump(exclude_unset=True)

    # Validate options and correct_answer compatibility if either is updated
    new_options = update_data.get("options", question.options)
    new_correct_answer = update_data.get("correct_answer", question.correct_answer)

    if new_options and new_correct_answer not in new_options:
        raise HTTPException(
            status_code=422,
            detail=f"correct_answer '{new_correct_answer}' must be one of the options: {new_options}"
        )

    for field, val in update_data.items():
        setattr(question, field, val)

    question.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(question)
    return question


@router.delete("/questions/{question_id}")
def delete_question(question_id: int, db: Session = Depends(get_db)):
    question = db.query(AptitudeQuestion).filter(AptitudeQuestion.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    db.delete(question)
    db.commit()
    return {"message": "Question deleted successfully", "id": question_id}
