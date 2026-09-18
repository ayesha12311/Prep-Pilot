from pydantic import BaseModel
from typing import List, Dict, Optional
from datetime import datetime

class ResumeReportResponse(BaseModel):
    id: int
    session_id: int
    parsed_skills: Optional[List[str]] = []
    parsed_education: Optional[List[str]] = []
    parsed_experience: Optional[List[str]] = []
    ats_score: float
    keyword_matches: Optional[Dict[str, List[str]]] = {}
    skill_gaps: Optional[Dict[str, List[str]]] = {}
    suggestions: Optional[List[str]] = []
    analyzed_at: datetime

    class Config:
        from_attributes = True
