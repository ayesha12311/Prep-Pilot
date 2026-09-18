"""
Resume schemas — Member 3: Resume Parsing + ATS Scoring

ResumeReportResponse is expanded with all new fields while preserving
existing fields for backward compatibility with:
    - UnifiedDashboard (Member 2)
    - OverallReadinessResponse (Member 5)
    - existing e2e tests

New schemas:
    ResumeStatusResponse — profile completeness check
    ResumeIssue          — single quality-check issue
"""

from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from datetime import datetime


# ---------------------------------------------------------------------------
# Single resume quality issue
# ---------------------------------------------------------------------------
class ResumeIssue(BaseModel):
    type:     str
    section:  str
    severity: str   # "error" | "warning" | "info"
    message:  str


# ---------------------------------------------------------------------------
# Full structured resume analysis report
# ---------------------------------------------------------------------------
class ResumeReportResponse(BaseModel):
    # --- Identity (existing) ---
    id:         int
    session_id: int

    # --- Existing fields (preserved for backward compat) ---
    parsed_skills:     Optional[List[str]]             = []
    parsed_education:  Optional[List[Any]]             = []
    parsed_experience: Optional[List[Any]]             = []
    ats_score:         float                           = 0.0
    keyword_matches:   Optional[Dict[str, List[str]]]  = {}
    skill_gaps:        Optional[Dict[str, List[str]]]  = {}
    suggestions:       Optional[List[str]]             = []
    analyzed_at:       datetime

    # --- New fields (Member 3) ---
    score_breakdown:         Optional[Dict[str, Any]]  = {}
    underrepresented_skills: Optional[List[str]]       = []
    resume_issues:           Optional[List[Any]]       = []
    projects:                Optional[List[Any]]       = []
    certifications:          Optional[List[str]]       = []
    analysis_metadata:       Optional[Dict[str, Any]]  = {}

    class Config:
        from_attributes = True


# ---------------------------------------------------------------------------
# Profile completeness / readiness check
# ---------------------------------------------------------------------------
class ResumeStatusResponse(BaseModel):
    """
    Returned by GET /resume/status/{session_id}.

    profile_complete: True  → resume and JD are present; analysis can run.
                      False → one or both are missing; direct user to Profile Setup.
    """
    session_id:       int
    profile_complete: bool
    has_resume:       bool
    has_jd:           bool
    resume_filename:  Optional[str] = None
    target_role:      Optional[str] = None
    message:          str
