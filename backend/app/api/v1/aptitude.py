from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.aptitude_result import AptitudeResult
from app.schemas.aptitude import AptitudeResultCreate, AptitudeResultResponse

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
