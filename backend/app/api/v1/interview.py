from fastapi import APIRouter, Depends, HTTPException, status
from app.api.deps import get_owned_session
from app.models.session import Session as CandidateSession
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.models.interview_report import InterviewReport
from app.models.interviewer_availability import InterviewerAvailability
from app.schemas.interview import InterviewReportCreate, InterviewReportResponse, SlotBookingRequest

router = APIRouter(prefix="/interview", tags=["Interview Module"])

@router.post("/submit/{session_id}", response_model=InterviewReportResponse)
def submit_interview_evaluation(session_id: int, report_in: InterviewReportCreate, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    total = round((report_in.content_score + report_in.communication_score + report_in.delivery_score) / 3.0, 2)

    interview_record = InterviewReport(
        session_id=session_id,
        mode=report_in.mode,
        content_score=report_in.content_score,
        communication_score=report_in.communication_score,
        delivery_score=report_in.delivery_score,
        total_score=total,
        feedback=report_in.feedback or "Strong domain knowledge; maintain clear speech pacing.",
        suggestions=report_in.suggestions or ["Elaborate on technical project architecture.", "Structure answers using STAR method."]
    )
    db.add(interview_record)
    db.commit()
    db.refresh(interview_record)

    return InterviewReportResponse.model_validate(interview_record)

@router.get("/report/{session_id}", response_model=InterviewReportResponse)
def get_interview_report(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    result = db.query(InterviewReport).filter(InterviewReport.session_id == session_id).order_by(InterviewReport.completed_at.desc()).first()
    if not result:
        raise HTTPException(status_code=404, detail="Interview report not found for this session.")
    return InterviewReportResponse.model_validate(result)

@router.get("/slots", response_model=List[dict])
def get_open_slots(db: Session = Depends(get_db)):
    slots = db.query(InterviewerAvailability).filter(InterviewerAvailability.is_booked == False).all()
    if not slots:
        # Seed default slots if empty
        default_slots = [
            InterviewerAvailability(interviewer_name="Senior Tech Lead", slot_time="Tomorrow at 2:00 PM", meeting_link="https://meet.jit.si/prep-pilot-slot1"),
            InterviewerAvailability(interviewer_name="Principal Engineer", slot_time="Tomorrow at 4:00 PM", meeting_link="https://meet.jit.si/prep-pilot-slot2")
        ]
        db.add_all(default_slots)
        db.commit()
        slots = db.query(InterviewerAvailability).filter(InterviewerAvailability.is_booked == False).all()
    
    return [
        {"id": s.id, "interviewer_name": s.interviewer_name, "slot_time": s.slot_time, "meeting_link": s.meeting_link}
        for s in slots
    ]
