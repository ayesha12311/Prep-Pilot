from sqlalchemy import Column, Integer, Float, JSON, DateTime, ForeignKey
from datetime import datetime
from app.core.database import Base

class ResumeAnalysis(Base):
    __tablename__ = "resume_analyses"

    id = Column(Integer, primary_key=True, index=True)
    profile_id = Column(Integer, ForeignKey("candidate_profiles.id"), nullable=False)
    parsed_skills = Column(JSON, nullable=True)  # List[str]
    parsed_education = Column(JSON, nullable=True)
    parsed_experience = Column(JSON, nullable=True)
    ats_score = Column(Float, nullable=False, default=0.0)
    keyword_matches = Column(JSON, nullable=True)
    analyzed_at = Column(DateTime, default=datetime.utcnow)

class SkillGapAnalysis(Base):
    __tablename__ = "skill_gap_analyses"

    id = Column(Integer, primary_key=True, index=True)
    profile_id = Column(Integer, ForeignKey("candidate_profiles.id"), nullable=False)
    missing_skills = Column(JSON, nullable=True)
    underrepresented_skills = Column(JSON, nullable=True)
    matched_skills = Column(JSON, nullable=True)
    improvement_suggestions = Column(JSON, nullable=True)
    analyzed_at = Column(DateTime, default=datetime.utcnow)
