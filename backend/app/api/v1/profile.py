"""
Profile Setup API — Member 2 (file handling fixed by Member 3)
==============================================================
CHANGES by Member 3:
    - File parsing now uses the shared ResumeParser (resume_parser.py)
      which supports PDF and DOCX correctly and handles validation.
    - Invalid files return clear error messages instead of silently storing
      garbled text.
    - File size and type validation added.
    - .doc (old binary) returns a clear "not supported" message.

All other Profile Setup logic is unchanged.
"""

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session as DBSession

from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.resume_report import ResumeReport
from app.schemas.profile import ProfileResponse
from app.services.resume_parser import parse_resume, ResumeParseError

router = APIRouter(prefix="/profile", tags=["Profile Setup"])


@router.post("/setup", response_model=ProfileResponse)
async def setup_profile(
    target_role: str = Form(...),
    job_description: str = Form(...),
    session_id: int = Form(1),
    file: UploadFile = File(None),
    db: DBSession = Depends(get_db),
):
    if not target_role.strip():
        raise HTTPException(status_code=400, detail="Target Role cannot be empty.")
    if not job_description.strip():
        raise HTTPException(status_code=400, detail="Job Description cannot be empty.")

    # Find or create candidate session with explicit id
    session = db.query(CandidateSession).filter(CandidateSession.id == session_id).first()
    if not session:
        session = CandidateSession(id=session_id, user_id=1, session_token=f"demo-session-{session_id}")
        db.add(session)
        db.commit()
        db.refresh(session)

    resume_text: str = ""
    filename: str | None = None

    if file and file.filename:
        content = await file.read()

        try:
            resume_text, detected_format = parse_resume(file.filename, content)
            filename = file.filename
        except ResumeParseError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            )

    # Save or update CandidateProfile
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session.id).first()
    if profile:
        resume_changed = bool(filename)
        jd_changed = (profile.job_description != job_description)

        # Invalidate existing ResumeReport if resume or JD changed
        if resume_changed or jd_changed:
            db.query(ResumeReport).filter(ResumeReport.session_id == session.id).delete()

        profile.target_role = target_role
        profile.job_description = job_description
        # Only update resume if a new file was uploaded
        if filename:
            profile.resume_filename = filename
            profile.resume_text = resume_text
    else:
        # Clear any orphaned report for this session on initial profile creation
        db.query(ResumeReport).filter(ResumeReport.session_id == session.id).delete()
        profile = CandidateProfile(
            session_id=session.id,
            user_id=session.user_id,
            target_role=target_role,
            job_description=job_description,
            resume_filename=filename,
            resume_text=resume_text,
        )
        db.add(profile)

    db.commit()
    db.refresh(profile)
    return ProfileResponse.model_validate(profile)


@router.get("/{session_id}", response_model=ProfileResponse)
def get_profile(session_id: int, db: DBSession = Depends(get_db)):
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found for this session.")
    return ProfileResponse.model_validate(profile)
