from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.api.deps import get_owned_session
from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.resume_report import ResumeReport
from app.models.aptitude_result import AptitudeResult
from app.models.interview_report import InterviewReport
from app.services.readiness_service import ReadinessService
from app.schemas.dashboard import OverallReadinessResponse, AptitudePracticeSummary
from app.schemas.resume import ResumeReportResponse
from app.schemas.aptitude import AptitudeResultResponse
from app.schemas.interview import InterviewReportResponse
from app.api.v1.resume import is_report_valid_for_profile
from app.services import practice_service
from app.services.recommendation_service import analyze_section_scores

router = APIRouter(prefix="/dashboard", tags=["Unified Dashboard"])


def build_aptitude_practice_summary(db: Session, session_id: int, aptitude_db):
    """
    Weak categories + recommendations for the dashboard.
    Prefers per-question practice history; falls back to the test's section scores.
    Never raises: a failure here must not break the whole dashboard.
    """
    try:
        records = practice_service.get_records(db, session_id)
        if records:
            analysis = practice_service.get_analysis(db, session_id)
            correct = sum(1 for r in records if r.is_correct)
            return AptitudePracticeSummary(
                source="practice",
                total_attempts=len(records),
                accuracy=round(correct * 100 / len(records), 1),
                weak_categories=list(analysis.weak_categories),
                strong_categories=list(analysis.strong_categories),
                recommendations=[r.model_dump() for r in analysis.recommendations],
            )
        if aptitude_db is not None and aptitude_db.section_scores:
            analysis = analyze_section_scores(dict(aptitude_db.section_scores))
            return AptitudePracticeSummary(
                source="test",
                weak_categories=list(analysis.weak_categories),
                strong_categories=list(analysis.strong_categories),
                recommendations=[r.model_dump() for r in analysis.recommendations],
            )
    except Exception as exc:  # noqa: BLE001
        print(f"[dashboard] aptitude practice summary skipped: {exc}")
    return None


@router.get("/{session_id}", response_model=OverallReadinessResponse)
def get_dashboard(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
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

    aptitude_practice = build_aptitude_practice_summary(db, session_id, aptitude_db)

    return OverallReadinessResponse(
        session_id=session_id,
        target_role=profile.target_role if profile else "Not Configured",
        job_description=profile.job_description if profile else "Not Configured",
        resume_report=resume_report,
        aptitude_report=aptitude_report,
        interview_report=interview_report,
        aptitude_practice=aptitude_practice,
        overall_readiness_score=readiness["overall_readiness_score"],
        completed_modules_count=readiness["completed_modules_count"]
    )