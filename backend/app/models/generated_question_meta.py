# backend/app/models/generated_question_meta.py
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String

from app.core.database import Base


class GeneratedQuestionMeta(Base):
    """Provenance for LLM-generated aptitude questions (Member 4)."""
    __tablename__ = "generated_question_meta"

    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, nullable=False, unique=True, index=True)  # aptitude_questions.id (no FK, same as practice_attempts)
    source = Column(String(50), nullable=False, default="llm")
    is_validated = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
