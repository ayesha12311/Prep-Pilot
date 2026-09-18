from sqlalchemy import Column, Integer, Float, JSON, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base

class ResumeReport(Base):
    __tablename__ = "resume_reports"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), unique=True, nullable=False)
    parsed_skills = Column(JSON, nullable=True)        # List of extracted skills
    parsed_education = Column(JSON, nullable=True)     # List of education entries
    parsed_experience = Column(JSON, nullable=True)    # List of experience/projects
    ats_score = Column(Float, nullable=False, default=0.0)
    keyword_matches = Column(JSON, nullable=True)      # {"matched": [...], "missing": [...]}
    skill_gaps = Column(JSON, nullable=True)           # {"missing": [...], "underrepresented": [...]}
    suggestions = Column(JSON, nullable=True)          # List of resume improvement tips
    analyzed_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("Session", back_populates="resume_report")
