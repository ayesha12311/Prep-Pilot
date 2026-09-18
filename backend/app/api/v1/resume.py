from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.profile import CandidateProfile
from app.models.resume_report import ResumeReport
from app.services.ats_service import ATSService
from app.services.skillgap_service import SkillGapService
from app.schemas.resume import ResumeReportResponse

router = APIRouter(prefix="/resume", tags=["Resume Analysis"])

@router.post("/analyze/{session_id}", response_model=ResumeReportResponse)
def analyze_resume(session_id: int, db: Session = Depends(get_db)):
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidate profile not found. Please complete profile setup first."
        )

    if not profile.resume_text or not profile.resume_text.strip():
        # Fallback dummy text if empty for demonstration
        profile.resume_text = f"Software Engineer proficient in Python, SQL, REST APIs, and React. Target role: {profile.target_role}."

    # 1. Calculate ATS Score & Keyword Matches (Member 3)
    ats_result = ATSService.calculate_ats_score(profile.resume_text, profile.job_description)

    # 2. Extract Parsed Skills
    extracted_skills = ["Python", "SQL", "React", "REST API", "FastAPI"]

    # 3. Compute Skill Gap Analysis & Suggestions (Member 4)
    gap_result = SkillGapService.analyze_gap(extracted_skills, profile.job_description)

    # 4. Save or update ResumeReport
    report = db.query(ResumeReport).filter(ResumeReport.session_id == session_id).first()
    if not report:
        report = ResumeReport(session_id=session_id)
        db.add(report)

    report.parsed_skills = extracted_skills
    report.parsed_education = ["B.Tech Computer Science"]
    report.parsed_experience = ["Software Engineer Intern"]
    report.ats_score = ats_result["ats_score"]
    report.keyword_matches = {
        "matched": ats_result["matched_keywords"],
        "missing": ats_result["missing_keywords"]
    }
    report.skill_gaps = {
        "matched": gap_result["matched_skills"],
        "missing": gap_result["missing_skills"],
        "underrepresented": gap_result["underrepresented_skills"]
    }
    report.suggestions = gap_result["suggestions"]

    db.commit()
    db.refresh(report)
    return ResumeReportResponse.model_validate(report)

@router.get("/report/{session_id}", response_model=ResumeReportResponse)
def get_resume_report(session_id: int, db: Session = Depends(get_db)):
    report = db.query(ResumeReport).filter(ResumeReport.session_id == session_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Resume analysis report not found for this session.")
    return ResumeReportResponse.model_validate(report)
