from sqlalchemy import Column, Integer, String, Text, JSON, DateTime
from datetime import datetime
from app.core.database import Base

class AptitudeQuestion(Base):
    __tablename__ = "aptitude_questions"

    id = Column(Integer, primary_key=True, index=True)
    question = Column(Text, nullable=False)
    options = Column(JSON, nullable=False)  # e.g. ["25", "40", "50", "60"]
    correct_answer = Column(String(500), nullable=False)
    category = Column(String(100), nullable=False, index=True)  # e.g. "Quantitative", "SQL"
    difficulty = Column(String(50), nullable=False, index=True)  # Easy, Medium, Hard
    role_tags = Column(JSON, nullable=True)  # e.g. ["Software Developer", "Full Stack Developer"]
    explanation = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
