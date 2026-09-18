from pydantic import BaseModel
from typing import Optional
from app.schemas.resume import ResumeReportResponse
from app.schemas.aptitude import AptitudeResultResponse
from app.schemas.interview import InterviewReportResponse

class OverallReadinessResponse(BaseModel):
    session_id: int
    target_role: Optional[str] = None
    job_description: Optional[str] = None
    resume_report: Optional[ResumeReportResponse] = None
    aptitude_report: Optional[AptitudeResultResponse] = None
    interview_report: Optional[InterviewReportResponse] = None
    overall_readiness_score: float
    completed_modules_count: int
