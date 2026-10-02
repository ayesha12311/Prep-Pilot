from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.aptitude_result import AptitudeResult
from app.schemas.aptitude import AptitudeResultCreate, AptitudeResultResponse
from typing import List, Optional
from pydantic import BaseModel
from app.models.profile import CandidateProfile
from app.models.aptitude_question import AptitudeQuestion
from app.schemas.aptitude_questions import SECTION_KEYS, section_key_for
from app.services.aptitude_weighting import weights_for, split_counts
from app.services.llm_question_service import ensure_questions, QuestionModelMissing, UnknownCategory
from app.services.practice_service import student_view
from app.services.question_validator import normalize_text

router = APIRouter(prefix="/aptitude", tags=["Aptitude Test"])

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


# ---------------------------------------------------------------------------
# Timed, role-weighted test (Module 2)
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


@router.post("/test/start")
def start_test(payload: TestStartRequest, db: Session = Depends(get_db)):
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


@router.post("/test/finish")
def finish_test(payload: TestFinishRequest, db: Session = Depends(get_db)):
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

    result = AptitudeResult(
        session_id=payload.session_id,
        section_scores=section_scores,
        strengths=strengths,
        weaknesses=weaknesses,
        total_score=total_score,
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