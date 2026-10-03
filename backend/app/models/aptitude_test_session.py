from sqlalchemy import Column, Integer, String, JSON, DateTime, ForeignKey, Float
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base

class AptitudeTestSession(Base):
    __tablename__ = "aptitude_test_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False, index=True)
    target_role = Column(String(100), nullable=True)
    difficulty = Column(String(50), nullable=False, default="Medium")
    question_ids = Column(JSON, nullable=False)               # list of int IDs e.g. [1, 5, 12, 18]
    user_answers = Column(JSON, nullable=False, default=dict) # dict e.g. {"1": "200", "5": "4 days"}
    start_time = Column(DateTime, nullable=False, default=datetime.utcnow)
    duration_seconds = Column(Integer, nullable=False, default=600)  # default 10 minutes
    deadline = Column(DateTime, nullable=False)               # start_time + duration_seconds
    submitted_at = Column(DateTime, nullable=True)
    status = Column(String(50), nullable=False, default="in_progress")  # in_progress, completed, expired
    total_score = Column(Float, nullable=True)
    section_scores = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("Session", foreign_keys=[session_id])
