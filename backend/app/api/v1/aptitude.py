import random
from typing import List, Optional, Dict
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_owned_session, get_owned_test_session, owned_session_or_404
from app.core.database import get_db
from app.models.user import User
from app.models.aptitude_result import AptitudeResult
from pydantic import BaseModel
from app.models.aptitude_question import AptitudeQuestion
from app.models.aptitude_test_session import AptitudeTestSession
from app.models.profile import CandidateProfile
from app.models.session import Session as CandidateSession
from app.schemas.aptitude import (
    AptitudeResultCreate,
    AptitudeResultResponse,
    AptitudeHistoryResponse,
    AptitudeQuestionCreate,
    AptitudeQuestionUpdate,
    AptitudeQuestionResponse,
    StudentQuestionResponse,
    AptitudeTestStartRequest,
    AptitudeTestSessionResponse,
    AptitudeTestSubmitRequest,
    AptitudeTestResultResponse,
    AptitudeQuestionReviewItem,
)
from app.schemas.aptitude_questions import SECTION_KEYS, section_key_for
from app.services.aptitude_selector import select_questions_for_jd
from app.services.aptitude_weighting import weights_for, split_counts
from app.services.llm_question_service import ensure_questions, QuestionModelMissing, UnknownCategory
from app.services.llm_service import LLMError
from app.services.practice_service import student_view
from app.services.question_validator import normalize_text
from app.services.aptitude_service import AptitudeEvaluationService

router = APIRouter(prefix="/aptitude", tags=["Aptitude Test"])


# --- EXISTING APTITUDE RESULT ROUTES ---

@router.post("/submit/{session_id}", response_model=AptitudeResultResponse)
def submit_aptitude_test(session_id: int, result_in: AptitudeResultCreate, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    """
    Evaluates submitted aptitude answers, calculates overall score, accuracy %,
    attempted/unattempted metrics, category breakdown, dynamic strengths/weaknesses,
    and records the completed attempt into the database.
    
    Supports both:
      - Answer mapping: {"answers": {"quant_1": "B", ...}, "time_taken_seconds": 180}
      - Legacy format: {"section_scores": {"quant": 88, ...}} for backward compatibility.
    """
    # Session existence/ownership is verified by get_owned_session

    # 1. Evaluated Submission Flow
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
def get_aptitude_report(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    """
    Returns the latest complete evaluated aptitude report for the specified session.
    """
    result = db.query(AptitudeResult).filter(AptitudeResult.session_id == session_id).order_by(AptitudeResult.completed_at.desc()).first()
    if not result:
        raise HTTPException(status_code=404, detail="Aptitude test result not found for this session.")
    return AptitudeResultResponse.model_validate(result)


@router.get("/history/{session_id}", response_model=AptitudeHistoryResponse)
def get_aptitude_history(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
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


# --- MEMBER 2: TIMED TEST ENGINE & JD SELECTION ENDPOINTS ---

@router.post("/test/start", response_model=AptitudeTestSessionResponse)
def start_aptitude_test(test_in: AptitudeTestStartRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned_session_or_404(db, user, test_in.session_id)
    now = datetime.utcnow()

    # Check for active existing test session to resume if not force_new
    if not test_in.force_new:
        existing = (
            db.query(AptitudeTestSession)
            .filter(
                AptitudeTestSession.session_id == test_in.session_id,
                AptitudeTestSession.status == "in_progress",
                AptitudeTestSession.deadline > now,
            )
            .order_by(AptitudeTestSession.created_at.desc())
            .first()
        )
        if existing:
            q_map = {q.id: q for q in db.query(AptitudeQuestion).filter(AptitudeQuestion.id.in_(existing.question_ids)).all()}
            ordered_questions = [StudentQuestionResponse.model_validate(q_map[qid]) for qid in existing.question_ids if qid in q_map]
            remaining = max(0, int((existing.deadline - now).total_seconds()))

            return AptitudeTestSessionResponse(
                test_session_id=existing.id,
                session_id=existing.session_id,
                target_role=existing.target_role,
                difficulty=existing.difficulty,
                questions=ordered_questions,
                user_answers=existing.user_answers or {},
                duration_seconds=existing.duration_seconds,
                deadline=existing.deadline,
                server_now=now,
                status=existing.status,
                remaining_seconds=remaining,
            )

    # Fetch candidate profile to get target_role and job_description
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == test_in.session_id).first()
    target_role = profile.target_role if profile else "Software Developer"
    job_description = profile.job_description if profile else ""

    # Deterministically select questions matching JD, role, and difficulty
    selected_questions = select_questions_for_jd(
        db=db,
        target_role=target_role,
        job_description=job_description,
        num_questions=test_in.num_questions,
        difficulty=test_in.difficulty,
    )

    if not selected_questions:
        raise HTTPException(
            status_code=404,
            detail="No questions found in question bank matching requirements.",
        )

    duration_seconds = max(60, test_in.duration_minutes * 60)
    deadline = now + timedelta(seconds=duration_seconds)
    q_ids = [q.id for q in selected_questions]

    new_test = AptitudeTestSession(
        session_id=test_in.session_id,
        target_role=target_role,
        difficulty=test_in.difficulty,
        question_ids=q_ids,
        user_answers={},
        start_time=now,
        duration_seconds=duration_seconds,
        deadline=deadline,
        status="in_progress",
        created_at=now,
    )
    db.add(new_test)
    db.commit()
    db.refresh(new_test)

    student_qs = [StudentQuestionResponse.model_validate(q) for q in selected_questions]

    return AptitudeTestSessionResponse(
        test_session_id=new_test.id,
        session_id=new_test.session_id,
        target_role=new_test.target_role,
        difficulty=new_test.difficulty,
        questions=student_qs,
        user_answers={},
        duration_seconds=duration_seconds,
        deadline=deadline,
        server_now=now,
        status="in_progress",
        remaining_seconds=duration_seconds,
    )


@router.get("/test/{test_session_id}", response_model=AptitudeTestSessionResponse)
def get_aptitude_test_session(test_session_id: int, test_session: AptitudeTestSession = Depends(get_owned_test_session), db: Session = Depends(get_db)):
    if not test_session:
        raise HTTPException(status_code=404, detail="Test session not found")

    now = datetime.utcnow()
    # Check if deadline passed while in progress
    if test_session.status == "in_progress" and now > test_session.deadline:
        test_session.status = "expired"
        db.commit()
        db.refresh(test_session)

    remaining = max(0, int((test_session.deadline - now).total_seconds()))

    q_map = {q.id: q for q in db.query(AptitudeQuestion).filter(AptitudeQuestion.id.in_(test_session.question_ids)).all()}
    ordered_questions = [StudentQuestionResponse.model_validate(q_map[qid]) for qid in test_session.question_ids if qid in q_map]

    return AptitudeTestSessionResponse(
        test_session_id=test_session.id,
        session_id=test_session.session_id,
        target_role=test_session.target_role,
        difficulty=test_session.difficulty,
        questions=ordered_questions,
        user_answers=test_session.user_answers or {},
        duration_seconds=test_session.duration_seconds,
        deadline=test_session.deadline,
        server_now=now,
        status=test_session.status,
        remaining_seconds=remaining,
    )


@router.post("/test/{test_session_id}/save-answer")
def save_test_answer(test_session_id: int, payload: Dict[str, Optional[str]], test_session: AptitudeTestSession = Depends(get_owned_test_session), db: Session = Depends(get_db)):
    if not test_session:
        raise HTTPException(status_code=404, detail="Test session not found")

    now = datetime.utcnow()
    if test_session.status != "in_progress" or now > test_session.deadline:
        raise HTTPException(status_code=400, detail="Test session is no longer active.")

    answers = dict(test_session.user_answers or {})
    question_id = str(payload.get("question_id"))
    selected_option = payload.get("selected_option")

    if question_id:
        if selected_option is None:
            answers.pop(question_id, None)
        else:
            answers[question_id] = selected_option
        test_session.user_answers = answers
        db.commit()

    return {"status": "saved", "user_answers": test_session.user_answers}


@router.post("/test/{test_session_id}/submit", response_model=AptitudeTestResultResponse)
def submit_test_session(test_session_id: int, submit_in: AptitudeTestSubmitRequest, test_session: AptitudeTestSession = Depends(get_owned_test_session), db: Session = Depends(get_db)):
    if not test_session:
        raise HTTPException(status_code=404, detail="Test session not found")

    now = datetime.utcnow()
    grace_seconds = 15
    is_expired = now > (test_session.deadline + timedelta(seconds=grace_seconds))

    # Merge answers
    answers = dict(test_session.user_answers or {})
    answers.update(submit_in.answers or {})

    # Fetch questions
    questions = db.query(AptitudeQuestion).filter(AptitudeQuestion.id.in_(test_session.question_ids)).all()
    q_map = {q.id: q for q in questions}

    correct_count = 0
    total_questions = len(test_session.question_ids)

    section_stats = {
        "quant": {"total": 0, "correct": 0},
        "logical": {"total": 0, "correct": 0},
        "verbal": {"total": 0, "correct": 0},
        "technical": {"total": 0, "correct": 0},
    }

    review_items: List[AptitudeQuestionReviewItem] = []

    for q_id in test_session.question_ids:
        q = q_map.get(q_id)
        if not q:
            continue

        cat_lower = (q.category or "").lower()
        if "quant" in cat_lower:
            sec_key = "quant"
        elif "logic" in cat_lower:
            sec_key = "logical"
        elif "verbal" in cat_lower:
            sec_key = "verbal"
        else:
            sec_key = "technical"

        section_stats[sec_key]["total"] += 1

        user_ans = answers.get(str(q_id))
        if user_ans is None and q_id in answers:
            user_ans = answers.get(q_id)
        if user_ans is not None:
            user_ans_str = str(user_ans).strip()
            user_ans = user_ans_str if user_ans_str else None

        is_correct = bool(user_ans and user_ans.strip() == q.correct_answer.strip())

        if is_correct:
            correct_count += 1
            section_stats[sec_key]["correct"] += 1

        review_items.append(
            AptitudeQuestionReviewItem(
                id=q.id,
                question_id=q.id,
                question=q.question,
                question_text=q.question,
                options=q.options,
                user_answer=user_ans,
                selected_option=user_ans,
                correct_answer=q.correct_answer,
                correct_option=q.correct_answer,
                is_correct=is_correct,
                status="correct" if is_correct else ("incorrect" if user_ans else "unattempted"),
                category=q.category,
                difficulty=q.difficulty,
                explanation=q.explanation,
            )
        )

    percentage = round((correct_count / max(1, total_questions)) * 100, 2)

    section_scores = {}
    for sec_key, stats in section_stats.items():
        if stats["total"] > 0:
            section_scores[sec_key] = round((stats["correct"] / stats["total"]) * 100, 2)
        else:
            section_scores[sec_key] = percentage

    strengths = []
    weaknesses = []
    for sec_key, score_val in section_scores.items():
        label = sec_key.capitalize()
        if score_val >= 70:
            strengths.append(f"{label} Proficiency")
        elif score_val < 50:
            weaknesses.append(f"{label} Practice Needed")

    if not strengths:
        strengths = ["Technical Readiness"]
    if not weaknesses:
        weaknesses = ["Time Management"]

    final_status = "expired" if is_expired else "completed"

    test_session.status = final_status
    test_session.submitted_at = now
    test_session.user_answers = answers
    test_session.total_score = percentage
    test_session.section_scores = section_scores

    # Calculate evaluation metrics
    attempted_count = len([k for k, v in answers.items() if v is not None and str(v).strip()])
    unattempted_count = max(0, total_questions - attempted_count)
    incorrect_count = max(0, attempted_count - correct_count)
    accuracy_pct = round((correct_count / attempted_count) * 100.0, 2) if attempted_count > 0 else 0.0
    duration_secs = int((now - test_session.start_time).total_seconds()) if test_session.start_time else 0

    cat_breakdown = {}
    for sec_key, stats in section_stats.items():
        tot = stats["total"]
        cor = stats["correct"]
        if tot > 0:
            cat_breakdown[sec_key] = {
                "total": tot,
                "attempted": tot,
                "unattempted": 0,
                "correct": cor,
                "incorrect": tot - cor,
                "accuracy": round((cor / tot) * 100.0, 2),
                "score": round((cor / tot) * 100.0, 2)
            }

    # Sync with AptitudeResult so UnifiedDashboard updates immediately
    result_record = AptitudeResult(
        session_id=test_session.session_id,
        section_scores=section_scores,
        strengths=strengths,
        weaknesses=weaknesses,
        total_score=percentage,
        total_questions=total_questions,
        attempted_questions=attempted_count,
        unattempted_questions=unattempted_count,
        correct_answers=correct_count,
        incorrect_answers=incorrect_count,
        accuracy=accuracy_pct,
        time_taken_seconds=duration_secs,
        category_scores=cat_breakdown,
        answers_summary=[item.model_dump() for item in review_items],
        completed_at=now,
    )
    db.add(result_record)
    db.commit()
    db.refresh(test_session)

    return AptitudeTestResultResponse(
        test_session_id=test_session.id,
        session_id=test_session.session_id,
        total_score=percentage,
        percentage=percentage,
        correct_count=correct_count,
        total_questions=total_questions,
        section_scores=section_scores,
        strengths=strengths,
        weaknesses=weaknesses,
        status=final_status,
        submitted_at=now,
        question_review=review_items,
    )


# ---------------------------------------------------------------------------
# Timed, role-weighted test with LLM Generation (Module 2, Member 4)
# ---------------------------------------------------------------------------
SECTION_LABELS = {
    "quant": "Quantitative Aptitude",
    "logical": "Logical Reasoning",
    "verbal": "Verbal Ability",
    "technical": "Technical Aptitude",
}


class TestStartRequest(BaseModel):
    session_id: int
    total_questions: int = 20
    difficulty: Optional[str] = None


class TestAnswer(BaseModel):
    question_id: int
    selected_answer: Optional[str] = None  # null = skipped


class TestFinishRequest(BaseModel):
    session_id: int
    answers: List[TestAnswer]  # send EVERY question from /test/start, null if skipped
    time_taken_seconds: Optional[int] = None


def _profile_or_404(db: Session, session_id: int) -> CandidateProfile:
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="No profile found for this session.")
    return profile


@router.post("/test/weighted/start", tags=["Aptitude Test"])
def start_weighted_test(payload: TestStartRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned_session_or_404(db, user, payload.session_id)
    profile = _profile_or_404(db, payload.session_id)
    role = profile.target_role or ""
    jd = profile.job_description or ""

    total = max(8, min(payload.total_questions, 40))
    weights = weights_for(role, jd)
    counts = split_counts(weights, total)

    sections = {}
    try:
        for key in SECTION_KEYS:
            rows = ensure_questions(db, key, counts[key], payload.difficulty, role, jd)
            sections[key] = [student_view(q) for q in rows[: counts[key]]]
    except UnknownCategory as e:
        raise HTTPException(status_code=422, detail=str(e))
    except (QuestionModelMissing, LLMError) as e:
        raise HTTPException(status_code=503, detail=str(e))

    actual = {k: len(v) for k, v in sections.items()}
    n = sum(actual.values())
    if n == 0:
        raise HTTPException(status_code=503, detail="No questions available for this role.")

    return {
        "session_id": payload.session_id,
        "target_role": role,
        "weights": weights,
        "requested_counts": counts,
        "actual_counts": actual,
        "short": actual != counts,
        "duration_seconds": 60 * n,
        "sections": sections,
    }


@router.post("/test/finish", tags=["Aptitude Test"])
@router.post("/test/weighted/finish", tags=["Aptitude Test"])
def finish_test(payload: TestFinishRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owned_session_or_404(db, user, payload.session_id)
    profile = _profile_or_404(db, payload.session_id)
    if not payload.answers:
        raise HTTPException(status_code=400, detail="No answers submitted.")

    ids = [a.question_id for a in payload.answers]
    rows = {q.id: q for q in db.query(AptitudeQuestion).filter(AptitudeQuestion.id.in_(ids)).all()}

    correct = {k: 0 for k in SECTION_KEYS}
    total = {k: 0 for k in SECTION_KEYS}
    seen = set()
    for a in payload.answers:
        q = rows.get(a.question_id)
        if q is None or a.question_id in seen:
            continue
        seen.add(a.question_id)
        key = section_key_for(q.category)
        if key is None:
            continue
        total[key] += 1
        if a.selected_answer and normalize_text(a.selected_answer) == normalize_text(q.correct_answer):
            correct[key] += 1

    if sum(total.values()) == 0:
        raise HTTPException(status_code=400, detail="No valid questions in submission.")

    section_scores = {
        k: (round(100.0 * correct[k] / total[k], 1) if total[k] else 0.0) for k in SECTION_KEYS
    }

    # Total weighted by this role's section weights, over sections that were actually tested.
    w = weights_for(profile.target_role or "", profile.job_description or "")
    present = [k for k in SECTION_KEYS if total[k]]
    denom = sum(w[k] for k in present) or 1.0
    total_score = round(sum(w[k] * section_scores[k] for k in present) / denom, 1)

    strengths = [SECTION_LABELS[k] for k in present if section_scores[k] >= 70]
    weaknesses = [SECTION_LABELS[k] for k in present if section_scores[k] < 50]

    tot_q = sum(total.values())
    cor_q = sum(correct.values())
    att_q = len([a for a in payload.answers if a.selected_answer is not None and str(a.selected_answer).strip()])
    acc_pct = round((cor_q / att_q) * 100.0, 2) if att_q > 0 else 0.0

    summary_items = []
    for a in payload.answers:
        q = rows.get(a.question_id)
        if not q:
            continue
        u_ans = str(a.selected_answer).strip() if a.selected_answer is not None and str(a.selected_answer).strip() else None
        is_c = bool(u_ans and normalize_text(u_ans) == normalize_text(q.correct_answer))
        summary_items.append({
            "id": q.id,
            "question_id": q.id,
            "question": q.question,
            "question_text": q.question,
            "options": q.options,
            "user_answer": u_ans,
            "selected_option": u_ans,
            "correct_answer": q.correct_answer,
            "correct_option": q.correct_answer,
            "is_correct": is_c,
            "status": "correct" if is_c else ("incorrect" if u_ans else "unattempted"),
            "category": q.category,
            "difficulty": q.difficulty,
            "explanation": q.explanation,
        })

    result = AptitudeResult(
        session_id=payload.session_id,
        section_scores=section_scores,
        strengths=strengths,
        weaknesses=weaknesses,
        total_score=total_score,
        total_questions=tot_q,
        attempted_questions=att_q,
        unattempted_questions=max(0, tot_q - att_q),
        correct_answers=cor_q,
        incorrect_answers=max(0, att_q - cor_q),
        accuracy=acc_pct,
        time_taken_seconds=payload.time_taken_seconds or 0,
        category_scores={k: {"total": total[k], "correct": correct[k], "score": section_scores.get(k, 0)} for k in SECTION_KEYS},
        answers_summary=summary_items,
        completed_at=datetime.utcnow(),
    )
    db.add(result)
    db.commit()
    db.refresh(result)

    return {
        "session_id": result.session_id,
        "total_score": result.total_score,
        "section_scores": result.section_scores,
        "strengths": result.strengths,
        "weaknesses": result.weaknesses,
        "completed_at": result.completed_at,
        "breakdown": {k: {"correct": correct[k], "total": total[k]} for k in SECTION_KEYS},
        "weights": w,
        "time_taken_seconds": payload.time_taken_seconds,
    }
