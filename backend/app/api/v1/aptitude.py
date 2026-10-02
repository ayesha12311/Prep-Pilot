from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.aptitude_result import AptitudeResult
from app.schemas.aptitude import (
    AptitudeResultCreate,
    AptitudeResultResponse,
    AptitudeHistoryResponse,
    AptitudeQuestionResponse
)
from app.services.aptitude_service import AptitudeEvaluationService

router = APIRouter(prefix="/aptitude", tags=["Aptitude Test"])

@router.get("/questions", response_model=List[AptitudeQuestionResponse])
def get_aptitude_questions():
    """
    Returns the curated aptitude question bank without exposing correct options
    or explanations, ready for candidate testing.
    """
    questions = AptitudeEvaluationService.get_questions(include_answers=False)
    return questions

@router.post("/submit/{session_id}", response_model=AptitudeResultResponse)
def submit_aptitude_test(session_id: int, result_in: AptitudeResultCreate, db: Session = Depends(get_db)):
    """
    Evaluates submitted aptitude answers, calculates overall score, accuracy %,
    attempted/unattempted metrics, category breakdown, dynamic strengths/weaknesses,
    and records the completed attempt into the database.
    
    Supports both:
      - Answer mapping: {"answers": {"quant_1": "B", ...}, "time_taken_seconds": 180}
      - Legacy format: {"section_scores": {"quant": 88, ...}} for backward compatibility.
    """
    # Ensure candidate session exists for foreign key integrity
    session = db.query(CandidateSession).filter(CandidateSession.id == session_id).first()
    if not session:
        session = CandidateSession(id=session_id, user_id=1, session_token=f"demo-session-{session_id}")
        db.add(session)
        db.commit()
        db.refresh(session)

    # 1. New Evaluated Submission Flow
    if result_in.answers is not None:
        eval_result = AptitudeEvaluationService.evaluate_submission(
            submitted_answers=result_in.answers,
            time_taken_seconds=result_in.time_taken_seconds or 0
        )
        aptitude_record = AptitudeResult(
            session_id=session_id,
            section_scores=eval_result["section_scores"],
            strengths=eval_result["strengths"],
            weaknesses=eval_result["weaknesses"],
            total_score=eval_result["total_score"],
            total_questions=eval_result["total_questions"],
            attempted_questions=eval_result["attempted_questions"],
            unattempted_questions=eval_result["unattempted_questions"],
            correct_answers=eval_result["correct_answers"],
            incorrect_answers=eval_result["incorrect_answers"],
            accuracy=eval_result["accuracy"],
            time_taken_seconds=eval_result["time_taken_seconds"],
            category_scores=eval_result["category_scores"],
            answers_summary=eval_result["answers_summary"]
        )
    # 2. Legacy Manual Scores Flow (Backward Compatibility)
    elif result_in.section_scores:
        scores = result_in.section_scores
        total = sum(scores.values()) / max(len(scores), 1)
        rounded_total = round(total, 2)
        total_q = max(len(scores) * 5, 20)
        correct_q = round((total / 100.0) * total_q)
        incorrect_q = total_q - correct_q

        # Auto-generate dynamic category breakdown for legacy scores
        cat_scores = {}
        for cat, sc in scores.items():
            cat_scores[cat] = {
                "total": 5,
                "attempted": 5,
                "unattempted": 0,
                "correct": round((sc / 100.0) * 5),
                "incorrect": 5 - round((sc / 100.0) * 5),
                "accuracy": round(sc, 2),
                "score": round(sc, 2)
            }

        dyn_strengths = result_in.strengths or [f"{k} ({v}%)" for k, v in scores.items() if v >= 75]
        if not dyn_strengths:
            dyn_strengths = ["Technical Problem Solving"]
        dyn_weaknesses = result_in.weaknesses or [f"{k} ({v}%)" for k, v in scores.items() if v < 70]
        if not dyn_weaknesses:
            dyn_weaknesses = ["Time Management Optimization"]

        aptitude_record = AptitudeResult(
            session_id=session_id,
            section_scores=scores,
            strengths=dyn_strengths,
            weaknesses=dyn_weaknesses,
            total_score=rounded_total,
            total_questions=total_q,
            attempted_questions=total_q,
            unattempted_questions=0,
            correct_answers=correct_q,
            incorrect_answers=incorrect_q,
            accuracy=rounded_total,
            time_taken_seconds=result_in.time_taken_seconds or 0,
            category_scores=cat_scores,
            answers_summary=[]
        )
    # 3. Default Empty Submission (Zero Attempted)
    else:
        eval_result = AptitudeEvaluationService.evaluate_submission(
            submitted_answers={},
            time_taken_seconds=result_in.time_taken_seconds or 0
        )
        aptitude_record = AptitudeResult(
            session_id=session_id,
            section_scores=eval_result["section_scores"],
            strengths=eval_result["strengths"],
            weaknesses=eval_result["weaknesses"],
            total_score=eval_result["total_score"],
            total_questions=eval_result["total_questions"],
            attempted_questions=eval_result["attempted_questions"],
            unattempted_questions=eval_result["unattempted_questions"],
            correct_answers=eval_result["correct_answers"],
            incorrect_answers=eval_result["incorrect_answers"],
            accuracy=eval_result["accuracy"],
            time_taken_seconds=eval_result["time_taken_seconds"],
            category_scores=eval_result["category_scores"],
            answers_summary=eval_result["answers_summary"]
        )

    db.add(aptitude_record)
    db.commit()
    db.refresh(aptitude_record)

    return AptitudeResultResponse.model_validate(aptitude_record)

@router.get("/report/{session_id}", response_model=AptitudeResultResponse)
def get_aptitude_report(session_id: int, db: Session = Depends(get_db)):
    """
    Returns the latest complete evaluated aptitude report for the specified session.
    """
    result = (
        db.query(AptitudeResult)
        .filter(AptitudeResult.session_id == session_id)
        .order_by(AptitudeResult.completed_at.desc())
        .first()
    )
    if not result:
        raise HTTPException(
            status_code=404,
            detail="Aptitude test result not found for this session."
        )
    return AptitudeResultResponse.model_validate(result)

@router.get("/history/{session_id}", response_model=AptitudeHistoryResponse)
def get_aptitude_history(session_id: int, db: Session = Depends(get_db)):
    """
    Returns all previous completed aptitude attempts for the session,
    ordered chronologically descending.
    """
    results = (
        db.query(AptitudeResult)
        .filter(AptitudeResult.session_id == session_id)
        .order_by(AptitudeResult.completed_at.desc())
        .all()
    )
    return AptitudeHistoryResponse(
        session_id=session_id,
        total_attempts=len(results),
        attempts=[AptitudeResultResponse.model_validate(r) for r in results]
    )
