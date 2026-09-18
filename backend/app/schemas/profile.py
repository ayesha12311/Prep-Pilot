from pydantic import BaseModel
from typing import Optional

class ProfileCreate(BaseModel):
    target_role: str
    job_description: str
    resume_text: Optional[str] = ""

class ProfileResponse(BaseModel):
    id: int
    session_id: int
    user_id: int
    target_role: str
    job_description: str
    resume_filename: Optional[str] = None
    resume_text: Optional[str] = None

    class Config:
        from_attributes = True
