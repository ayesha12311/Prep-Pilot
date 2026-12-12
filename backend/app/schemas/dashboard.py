from pydantic import BaseModel
from typing import List, Optional
from app.schemas.resume import ResumeReportResponse
from app.schemas.aptitude import AptitudeResultResponse
from app.schemas.interview import InterviewReportResponse


class AptitudePracticeSummary(BaseModel):
    """Aptitude insights shown on the dashboard (Member 4)."""
    source: str                      # "practice" (from attempts) or "test" (from section scores)
    total_attempts: int = 0
    accuracy: Optional[float] = None  # % correct across practice attempts, None if no attempts
    weak_categories: List[str] = []
    strong_categories: List[str] = []
    recommendations: List[dict] = []


class OverallReadinessResponse(BaseModel):
    session_id: int
    target_role: Optional[str] = None
    job_description: Optional[str] = None
    resume_report: Optional[ResumeReportResponse] = None
    aptitude_report: Optional[AptitudeResultResponse] = None
    interview_report: Optional[InterviewReportResponse] = None
    aptitude_practice: Optional[AptitudePracticeSummary] = None
    overall_readiness_score: float
    completed_modules_count: int