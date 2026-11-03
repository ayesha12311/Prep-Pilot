from sqlalchemy import Column, Integer, String, Float, Text, JSON, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base


class InterviewReport(Base):
    """
    Combined Module 3 (AI Bot) & Module 4 (Human) Interview Report.
    Shared contract fields: id, session_id, mode, overall_score, strengths, weaknesses, advice,
    speech_score (nullable), visual_score (nullable), per_question (JSON).
    Backward compatibility fields are preserved for existing dashboard/tests.
    """
    __tablename__ = "interview_reports"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False, index=True)
    interview_id = Column(Integer, ForeignKey("interview_sessions.id", ondelete="SET NULL"), nullable=True, index=True)
    
    # Contract: mode is "ai" or "human"
    mode = Column(String, nullable=False, default="ai")
    
    # Module 3 scoring contract: 0.0 to 10.0 scale
    overall_score = Column(Float, nullable=True)
    strengths = Column(JSON, nullable=True, default=list)      # list[str]
    weaknesses = Column(JSON, nullable=True, default=list)     # list[str]
    advice = Column(Text, nullable=True)
    
    speech_score = Column(Float, nullable=True)                # nullable (null if failed or human)
    visual_score = Column(Float, nullable=True)                # nullable (null if camera off, failed, or human)
    per_question = Column(JSON, nullable=True, default=list)   # detailed Q&A breakdown with follow-ups
    
    status = Column(String, nullable=False, default="finished")  # "pending", "in_progress", "finished"
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, default=datetime.utcnow)

    # Backward compatibility fields for Module 1/2 tests and legacy submit
    content_score = Column(Float, nullable=True, default=0.0)
    communication_score = Column(Float, nullable=True, default=0.0)
    delivery_score = Column(Float, nullable=True, default=0.0)
    total_score = Column(Float, nullable=True, default=0.0)
    feedback = Column(Text, nullable=True)
    suggestions = Column(JSON, nullable=True, default=list)

    # Relationships
    session = relationship("Session", back_populates="interview_reports")
    interview_session = relationship("InterviewSession", back_populates="report")
