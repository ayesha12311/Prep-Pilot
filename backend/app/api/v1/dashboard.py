from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.profile import CandidateProfile
from app.models.resume_report import ResumeReport
from app.models.aptitude_result import AptitudeResult
from app.models.interview_report import InterviewReport
from app.services.readiness_service import ReadinessService
from app.schemas.dashboard import OverallReadinessResponse
from app.schemas.resume import ResumeReportResponse
from app.schemas.aptitude import AptitudeResultResponse
from app.schemas.interview import InterviewReportResponse
from app.api.v1.resume import is_report_valid_for_profile

router = APIRouter(prefix="/dashboard", tags=["Unified Dashboard"])

@router.get("/{session_id}", response_model=OverallReadinessResponse)
def get_dashboard(session_id: int, db: Session = Depends(get_db)):
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    has_resume = bool(profile and profile.resume_text and profile.resume_text.strip())
    
    resume_db = None
    if has_resume:
        existing_report = db.query(ResumeReport).filter(ResumeReport.session_id == session_id).first()
        if existing_report and is_report_valid_for_profile(existing_report, profile):
            resume_db = existing_report
        elif existing_report:
            db.delete(existing_report)
            db.commit()
    aptitude_db = db.query(AptitudeResult).filter(AptitudeResult.session_id == session_id).order_by(AptitudeResult.completed_at.desc()).first()
    interview_db = db.query(InterviewReport).filter(InterviewReport.session_id == session_id).order_by(InterviewReport.completed_at.desc()).first()

    resume_report = ResumeReportResponse.model_validate(resume_db) if resume_db else None
    aptitude_report = AptitudeResultResponse.model_validate(aptitude_db) if aptitude_db else None
    interview_report = InterviewReportResponse.model_validate(interview_db) if interview_db else None

    ats_score = resume_report.ats_score if resume_report else 0.0
    aptitude_score = aptitude_report.total_score if aptitude_report else 0.0
    interview_score = interview_report.total_score if interview_report else 0.0

    readiness = ReadinessService.calculate_overall_readiness(
        ats_score=ats_score,
        aptitude_score=aptitude_score,
        interview_score=interview_score
    )

    return OverallReadinessResponse(
        session_id=session_id,
        target_role=profile.target_role if profile else "Not Configured",
        job_description=profile.job_description if profile else "Not Configured",
        resume_report=resume_report,
        aptitude_report=aptitude_report,
        interview_report=interview_report,
        overall_readiness_score=readiness["overall_readiness_score"],
        completed_modules_count=readiness["completed_modules_count"]
    )
