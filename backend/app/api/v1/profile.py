from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.schemas.profile import ProfileResponse

router = APIRouter(prefix="/profile", tags=["Profile Setup"])

@router.post("/setup", response_model=ProfileResponse)
async def setup_profile(
    target_role: str = Form(...),
    job_description: str = Form(...),
    session_id: int = Form(1),
    file: UploadFile = File(None),
    db: Session = Depends(get_db)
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

    resume_text = ""
    filename = None

    if file:
        filename = file.filename
        content = await file.read()
        if filename.endswith(".pdf"):
            try:
                import fitz
                doc = fitz.open(stream=content, filetype="pdf")
                for page in doc:
                    resume_text += page.get_text()
            except Exception:
                resume_text = content.decode("utf-8", errors="ignore")
        else:
            resume_text = content.decode("utf-8", errors="ignore")

    # Save or update CandidateProfile
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session.id).first()
    if profile:
        profile.target_role = target_role
        profile.job_description = job_description
        if filename:
            profile.resume_filename = filename
            profile.resume_text = resume_text
    else:
        profile = CandidateProfile(
            session_id=session.id,
            user_id=session.user_id,
            target_role=target_role,
            job_description=job_description,
            resume_filename=filename,
            resume_text=resume_text
        )
        db.add(profile)

    db.commit()
    db.refresh(profile)
    return ProfileResponse.model_validate(profile)

@router.get("/{session_id}", response_model=ProfileResponse)
def get_profile(session_id: int, db: Session = Depends(get_db)):
    profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == session_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found for this session.")
    return ProfileResponse.model_validate(profile)
