from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class InterviewReportCreate(BaseModel):
    mode: str = "AI"  # "AI" or "Human"
    content_score: float
    communication_score: float
    delivery_score: float
    feedback: Optional[str] = ""
    suggestions: Optional[List[str]] = []

class InterviewReportResponse(BaseModel):
    id: int
    session_id: int
    mode: str
    content_score: float
    communication_score: float
    delivery_score: float
    total_score: float
    feedback: Optional[str] = ""
    suggestions: Optional[List[str]] = []
    completed_at: datetime

    class Config:
        from_attributes = True

class SlotBookingRequest(BaseModel):
    slot_id: int
