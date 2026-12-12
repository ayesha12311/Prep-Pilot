from sqlalchemy import Column, Integer, Float, JSON, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base

class AptitudeResult(Base):
    __tablename__ = "aptitude_results"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False)
    section_scores = Column(JSON, nullable=False)  # {"quant": 80, "logical": 90, "verbal": 70, "technical": 85}
    strengths = Column(JSON, nullable=True)       # ["Logical Reasoning", "Data Structures"]
    weaknesses = Column(JSON, nullable=True)      # ["Verbal Ability"]
    total_score = Column(Float, nullable=False, default=0.0)
    total_questions = Column(Integer, nullable=False, default=0)
    attempted_questions = Column(Integer, nullable=False, default=0)
    unattempted_questions = Column(Integer, nullable=False, default=0)
    correct_answers = Column(Integer, nullable=False, default=0)
    incorrect_answers = Column(Integer, nullable=False, default=0)
    accuracy = Column(Float, nullable=False, default=0.0)
    time_taken_seconds = Column(Integer, nullable=False, default=0)
    category_scores = Column(JSON, nullable=True)
    answers_summary = Column(JSON, nullable=True)
    completed_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("Session", back_populates="aptitude_results")
