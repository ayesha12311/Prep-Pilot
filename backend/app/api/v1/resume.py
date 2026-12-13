"""
Resume Analysis API — Member 3: Resume Parsing + ATS Scoring
=============================================================
Endpoints:

    GET  /resume/status/{session_id}
        Profile completeness check — tells frontend whether resume + JD
        are present and whether analysis can run.

    POST /resume/analyze/{session_id}
        Full analysis pipeline using the candidate's STORED resume_text and
        job_description from CandidateProfile.
        Does NOT accept a file upload — resume is already in Profile Setup.

    GET  /resume/report/{session_id}
        Retrieve the most recent analysis report for the session.

Architecture:
    The endpoint reads CandidateProfile.resume_text and .job_description
    (set by Member 2's /profile/setup).  There is ONE source of truth
    for resume and JD data.  This module does NOT store or accept
    a second resume file.

Note: session_id-based auth follows the existing project pattern.
      Member 5 can add JWT get_current_user enforcement when ready.
"""

import hashlib
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from app.api.deps import get_owned_session
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.resume_report import ResumeReport
from app.schemas.resume import ResumeReportResponse, ResumeStatusResponse
from app.services.ats_service import ATSService
from app.services.info_extractor import extract_all
from app.services.jd_processor import process_jd
from app.services.matching_engine import match_skills
from app.services.resume_recommendation import build_recommendation
from app.services.resume_parser import parse_resume, ResumeParseError
from app.services.resume_quality import check_resume_quality, quality_check_results
from app.services.section_detector import detect_sections
from app.services.skillgap_service import SkillGapService, group_resume_skills, improvement_actions
from app.services.text_cleaner import clean_resume_text

router = APIRouter(prefix="/resume", tags=["Resume Analysis"])


# ---------------------------------------------------------------------------
# Helpers: SHA-256 Hashing & Lifecycle Validation
# ---------------------------------------------------------------------------
def compute_text_hash(text: Optional[str]) -> str:
    """Compute SHA-256 hash of the exact persisted text string."""
    return hashlib.sha256((text or "").encode("utf-8")).hexdigest()


def is_report_valid_for_profile(
    report: Optional[ResumeReport], profile: Optional[CandidateProfile]
) -> bool:
    """
    Validate that a ResumeReport corresponds strictly to the profile's current
    persisted resume_text and job_description.
    """
    if not report or not profile:
        return False
    if not (profile.resume_text and profile.resume_text.strip()):
        return False
    if not (profile.job_description and profile.job_description.strip()):
        return False

    metadata = report.analysis_metadata or {}
    stored_resume_hash = metadata.get("resume_hash")
    stored_jd_hash = metadata.get("jd_hash")

    # If hashes are missing (e.g. legacy report), treat as stale/invalid
    if not stored_resume_hash or not stored_jd_hash:
        return False

    current_resume_hash = compute_text_hash(profile.resume_text)
    current_jd_hash = compute_text_hash(profile.job_description)

    return (stored_resume_hash == current_resume_hash) and (stored_jd_hash == current_jd_hash)


# ---------------------------------------------------------------------------
# Helper: load profile or raise 404
# ---------------------------------------------------------------------------
def _get_profile(session_id: int, db: Session) -> CandidateProfile:
    profile = (
        db.query(CandidateProfile)
        .filter(CandidateProfile.session_id == session_id)
        .first()
    )
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "Candidate profile not found for this session. "
                "Please complete Profile Setup first."
            ),
        )
    return profile


# ---------------------------------------------------------------------------
# GET /resume/status/{session_id}
# ---------------------------------------------------------------------------
@router.get("/status/{session_id}", response_model=ResumeStatusResponse)
def get_resume_status(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    """
    Check whether the candidate's profile has the data needed for analysis.

    Used by the frontend to decide whether to show:
        - "Complete Profile Setup" CTA, or
        - "Run Analysis" button.
    """
    profile = (
        db.query(CandidateProfile)
        .filter(CandidateProfile.session_id == session_id)
        .first()
    )

    if not profile:
        return ResumeStatusResponse(
            session_id=session_id,
            profile_complete=False,
            has_resume=False,
            has_jd=False,
            message="No profile found. Please complete Profile Setup first.",
        )

    has_resume = bool(profile.resume_text and profile.resume_text.strip())
    has_jd = bool(profile.job_description and profile.job_description.strip())
    complete = has_resume and has_jd

    if complete:
        message = (
            f"Profile ready. Resume ({profile.resume_filename or 'text'}) "
            f"and Job Description are available. You can run analysis."
        )
    elif not has_resume and not has_jd:
        message = (
            "Both resume and Job Description are missing. "
            "Please complete Profile Setup."
        )
    elif not has_resume:
        message = (
            "Resume not found in your profile. "
            "Please upload your resume in Profile Setup."
        )
    else:
        message = (
            "Job Description not found in your profile. "
            "Please add a Job Description in Profile Setup."
        )

    return ResumeStatusResponse(
        session_id=session_id,
        profile_complete=complete,
        has_resume=has_resume,
        has_jd=has_jd,
        resume_filename=profile.resume_filename,
        target_role=profile.target_role,
        message=message,
    )


# ---------------------------------------------------------------------------
# POST /resume/analyze/{session_id}
# ---------------------------------------------------------------------------
@router.post("/analyze/{session_id}", response_model=ResumeReportResponse)
async def analyze_resume(
    session_id: int,
    session: CandidateSession = Depends(get_owned_session),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db)
):
    """
    Run full resume analysis pipeline on an uploaded resume file or on
    the candidate's stored resume + JD.
    """
    if file and file.filename:
        content = await file.read()
        try:
            resume_text, detected_format = parse_resume(file.filename, content)
        except ResumeParseError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            )

        # Session ownership is already verified by get_owned_session
        profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session.id).first()
        if not profile:
            profile = CandidateProfile(
                session_id=session.id,
                user_id=session.user_id,
                target_role="Software Engineer",
                job_description=(
                    "We are seeking a Software Engineer skilled in Python, SQL, REST APIs, "
                    "System Design, React, and Data Structures. The ideal candidate will design "
                    "scalable microservices, collaborate across engineering teams, and deliver "
                    "robust test-driven code."
                ),
                resume_filename=file.filename,
                resume_text=resume_text,
            )
            db.add(profile)
        else:
            profile.resume_filename = file.filename
            profile.resume_text = resume_text

        # Invalidate existing report for previous resume
        db.query(ResumeReport).filter(ResumeReport.session_id == session_id).delete()
        db.commit()
        db.refresh(profile)
    else:
        profile = _get_profile(session_id, db)

    # --- Validate required data: resume and JD must be persisted ---
    has_resume = bool(profile.resume_text and profile.resume_text.strip())
    has_jd = bool(profile.job_description and profile.job_description.strip())

    if not has_resume:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Cannot perform resume analysis: Candidate has not uploaded a resume. "
                "Please upload a resume in Profile Setup first."
            ),
        )

    if not has_jd:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Cannot perform resume analysis: Job Description is missing. "
                "Please provide a Job Description in Profile Setup first."
            ),
        )

    report = (
        db.query(ResumeReport)
        .filter(ResumeReport.session_id == session_id)
        .first()
    )
    if not report:
        report = ResumeReport(session_id=session_id)
        db.add(report)

    _populate_report(report, profile)
    db.commit()
    db.refresh(report)

    return ResumeReportResponse.model_validate(report)


def current_resume_report(report, profile):
    """Upgrade previously saved results in memory without changing their analysis date."""
    if "recommendation" not in (report.analysis_metadata or {}):
        updated = ResumeReport(id=report.id, session_id=report.session_id)
        _populate_report(updated, profile)
        updated.analyzed_at = report.analyzed_at
        updated.analysis_metadata["analyzed_at"] = report.analyzed_at.isoformat()
        report = updated
    return ResumeReportResponse.model_validate(report)


def _populate_report(report, profile):
    resume_text_raw = profile.resume_text
    jd_text_raw = profile.job_description

    # ===================================================================
    # STEP 1 — Clean resume text
    # ===================================================================
    cleaned_resume = clean_resume_text(resume_text_raw)

    # ===================================================================
    # STEP 2 — Detect sections
    # ===================================================================
    sections = detect_sections(cleaned_resume)

    # ===================================================================
    # STEP 3 — Structured extraction
    # ===================================================================
    extracted = extract_all(cleaned_resume, sections)
    resume_skills   = extracted["skills"]
    resume_edu      = extracted["education"]
    resume_exp      = extracted["experience"]
    resume_projects = extracted["projects"]
    resume_certs    = extracted["certifications"]

    # ===================================================================
    # STEP 4 — Process JD
    # ===================================================================
    jd_result = process_jd(jd_text_raw)
    cleaned_jd = jd_result["cleaned_jd"]

    # ===================================================================
    # STEP 5 — Skill matching
    # ===================================================================
    match_result = match_skills(
        resume_skills=resume_skills,
        jd_required_skills=jd_result["required_skills"],
        jd_preferred_skills=jd_result["preferred_skills"],
        sections=sections,
    )

    matched_skills          = match_result["matched_skills"]
    missing_skills          = match_result["missing_skills"]
    underrepresented_skills = match_result["underrepresented_skills"]

    # ===================================================================
    # STEP 6 — ATS Score
    # ===================================================================
    ats_result = ATSService.calculate_ats_score(
        resume_text=cleaned_resume,
        job_description=cleaned_jd or jd_text_raw,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        underrepresented_skills=underrepresented_skills,
        detected_sections=sections,
    )

    # ===================================================================
    # STEP 7 — Quality checks
    # ===================================================================
    quality_issues = check_resume_quality(cleaned_resume, sections, resume_skills)

    # ===================================================================
    # STEP 8 — Deterministic Skill Gap Analysis & Suggestions
    # ===================================================================
    gap_result = SkillGapService.analyze_gap(
        parsed_skills=resume_skills,
        job_description=jd_text_raw,
        sections=sections,
        match_result=match_result,
        jd_result=jd_result,
    )

    # ===================================================================
    # Existing fields (backward compat)
    report.parsed_skills     = resume_skills
    report.parsed_education  = resume_edu
    report.parsed_experience = resume_exp
    report.ats_score         = ats_result["ats_score"]
    report.keyword_matches   = {
        "matched": ats_result["matched_keywords"],
        "missing": ats_result["missing_keywords"],
    }
    report.skill_gaps = {
        "matched":                 matched_skills,
        "missing":                 missing_skills,
        "underrepresented":        underrepresented_skills,
        "matched_skills":          matched_skills,
        "missing_skills":          missing_skills,
        "missing_details":         gap_result.get("missing_details", []),
        "needs_improvement":       gap_result.get("needs_improvement", []),
        "matched_details":         gap_result.get("matched_details", []),
        "skill_coverage":          gap_result.get("skill_coverage", {}),
        "category_breakdown":      gap_result.get("category_breakdown", {}),
        "preferred_matched":       gap_result.get("preferred_matched", []),
        "preferred_missing":       gap_result.get("preferred_missing", []),
    }
    actions = improvement_actions(gap_result, sections, quality_issues)
    report.suggestions = [action["advice"] for action in actions]
    report.analyzed_at = datetime.utcnow()

    # New fields
    resume_hash = compute_text_hash(profile.resume_text)
    jd_hash = compute_text_hash(profile.job_description)

    report.score_breakdown         = ats_result["score_breakdown"]
    report.underrepresented_skills = underrepresented_skills
    report.resume_issues           = quality_issues
    report.projects                = resume_projects
    report.certifications          = resume_certs
    report.analysis_metadata       = {
        "target_role":   profile.target_role,
        "analyzed_at":   datetime.utcnow().isoformat(),
        "resume_format": profile.resume_filename.rsplit(".", 1)[-1].lower()
                         if profile.resume_filename else "text",
        "has_resume":    True,
        "has_jd":        True,
        "contact_info":  extracted["contact_info"],
        "resume_filename": profile.resume_filename,
        "summary": " ".join(sections.get("summary", "").split()),
        "additional_sections": {
            key: sections[key] for key in ("personal_info", "achievements", "publications",
                                            "languages", "interests", "references") if key in sections
        },
        "required_skills": jd_result.get("explicit_required", []),
        "recommendation": build_recommendation(
            extracted, jd_result, gap_result, report.score_breakdown
        ),
        "qualification_requirements": jd_result.get("qualification_requirements", []),
        "min_years_experience":       jd_result.get("min_years_experience"),
        "quality_checks": quality_check_results(quality_issues),
        "skill_groups": group_resume_skills(resume_skills),
        "actions": actions,
        "scoring_version": 2,
        "resume_hash":   resume_hash,
        "jd_hash":       jd_hash,
    }

# ---------------------------------------------------------------------------
# GET /resume/report/{session_id}
# ---------------------------------------------------------------------------
@router.get("/report/{session_id}", response_model=ResumeReportResponse)
def get_resume_report(session_id: int, _owned: CandidateSession = Depends(get_owned_session), db: Session = Depends(get_db)):
    """
    Retrieve the most recent analysis report for the session.

    Returns 404 if analysis has not been run yet, candidate has no active resume/JD,
    or the stored report does not correspond to the current resume/JD.
    """
    profile = (
        db.query(CandidateProfile)
        .filter(CandidateProfile.session_id == session_id)
        .first()
    )
    if not profile or not (profile.resume_text and profile.resume_text.strip()):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "No active resume found for this candidate. "
                "Please upload a resume in Profile Setup."
            ),
        )

    if not (profile.job_description and profile.job_description.strip()):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "No active Job Description found for this candidate. "
                "Please provide a Job Description in Profile Setup."
            ),
        )

    report = (
        db.query(ResumeReport)
        .filter(ResumeReport.session_id == session_id)
        .first()
    )
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "No analysis report found for this session. "
                "Please run Resume Analysis first."
            ),
        )

    if (report.analysis_metadata or {}).get("scoring_version") != 2:
        raise HTTPException(status_code=404, detail="Run analysis to update your score.")

    if not is_report_valid_for_profile(report, profile):
        db.delete(report)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "No analysis report found for the current resume and job description. "
                "Please run Resume Analysis."
            ),
        )

    return current_resume_report(report, profile)
