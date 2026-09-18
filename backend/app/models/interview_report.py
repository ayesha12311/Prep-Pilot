from sqlalchemy import Column, Integer, String, Float, Text, JSON, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base

class InterviewReport(Base):
    __tablename__ = "interview_reports"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False)
    mode = Column(String, nullable=False, default="AI")  # "AI" or "Human"
    content_score = Column(Float, nullable=False, default=0.0)
    communication_score = Column(Float, nullable=False, default=0.0)
    delivery_score = Column(Float, nullable=False, default=0.0)
    total_score = Column(Float, nullable=False, default=0.0)
    feedback = Column(Text, nullable=True)
    suggestions = Column(JSON, nullable=True)           # List[str]
    completed_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("Session", back_populates="interview_reports")
