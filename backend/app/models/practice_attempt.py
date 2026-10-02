# backend/app/models/practice_attempt.py
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String

from app.core.database import Base


class PracticeAttempt(Base):
    """One answered question in practice or retry mode (Member 4)."""
    __tablename__ = "practice_attempts"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, nullable=False, index=True)
    question_id = Column(Integer, nullable=False, index=True)  # aptitude_questions.id (no FK on purpose)
    category = Column(String(100), nullable=False)
    difficulty = Column(String(50), nullable=False, default="Medium")
    selected_answer = Column(String(500), nullable=False)
    is_correct = Column(Boolean, nullable=False)
    time_taken_seconds = Column(Integer, nullable=True)
    mode = Column(String(20), nullable=False, default="practice")  # practice | retry
    created_at = Column(DateTime, default=datetime.utcnow)