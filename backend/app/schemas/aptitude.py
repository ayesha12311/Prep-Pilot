from pydantic import BaseModel
from typing import Dict, List, Optional
from datetime import datetime

class AptitudeResultCreate(BaseModel):
    section_scores: Dict[str, float]
    strengths: Optional[List[str]] = []
    weaknesses: Optional[List[str]] = []

class AptitudeResultResponse(BaseModel):
    id: int
    session_id: int
    section_scores: Dict[str, float]
    strengths: List[str]
    weaknesses: List[str]
    total_score: float
    completed_at: datetime

    class Config:
        from_attributes = True
