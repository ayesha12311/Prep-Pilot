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
    total_score = Column(Float, nullable=True)
    feedback = Column(Text, nullable=True)
    suggestions = Column(JSON, nullable=True)           # List[str]
    completed_at = Column(DateTime, default=datetime.utcnow)

    # Module 3 fields
    interview_id = Column(Integer, ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=True, unique=True, index=True)
    overall_score = Column(Float, nullable=True)
    strengths = Column(JSON, nullable=True)             # List[str]
    weaknesses = Column(JSON, nullable=True)            # List[str]
    advice = Column(Text, nullable=True)
    speech_score = Column(Float, nullable=True)
    visual_score = Column(Float, nullable=True)
    per_question = Column(JSON, nullable=True)          # List[dict]
    status = Column(String, nullable=True, default="completed")
    created_at = Column(DateTime, default=datetime.utcnow)

    # Module 4 (Human Interview) shared column
    human_feedback_json = Column(JSON, nullable=True)

    session = relationship("Session", back_populates="interview_reports")
    interview_session = relationship("InterviewSession", back_populates="report")
