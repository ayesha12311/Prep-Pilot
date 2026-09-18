from sqlalchemy import Column, Integer, String, Boolean, DateTime
from datetime import datetime
from app.core.database import Base

class InterviewerAvailability(Base):
    __tablename__ = "interviewer_availability"

    id = Column(Integer, primary_key=True, index=True)
    interviewer_name = Column(String, nullable=False)
    slot_time = Column(String, nullable=False)  # ISO string or human-readable format
    is_booked = Column(Boolean, default=False)
    booked_by_session_id = Column(Integer, nullable=True)
    meeting_link = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
