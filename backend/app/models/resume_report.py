"""
ResumeReport model — extended for Member 3 full structured report.

Changes from original:
    - Added score_breakdown     (JSON) — weighted component breakdown
    - Added underrepresented_skills (JSON) — skills with weak evidence
    - Added resume_issues       (JSON) — quality check issue list
    - Added projects            (JSON) — extracted projects
    - Added certifications      (JSON) — extracted certifications
    - Added analysis_metadata   (JSON) — target_role, analyzed_at, format

Existing columns preserved for backward compatibility with dashboard
and other members' code:
    - parsed_skills
    - parsed_education
    - parsed_experience
    - ats_score
    - keyword_matches
    - skill_gaps
    - suggestions
    - analyzed_at

The session relationship is unchanged — ResumeReport is still 1:1 with Session.
"""

from sqlalchemy import Column, Integer, Float, JSON, DateTime, String, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base


class ResumeReport(Base):
    __tablename__ = "resume_reports"

    # --- Identity & ownership ---
    id          = Column(Integer, primary_key=True, index=True)
    session_id  = Column(Integer, ForeignKey("sessions.id"), unique=True, nullable=False)

    # --- Existing columns (Member 2 dashboard compatibility) ---
    parsed_skills     = Column(JSON, nullable=True)   # List[str] — extracted skills
    parsed_education  = Column(JSON, nullable=True)   # List[dict] — structured education
    parsed_experience = Column(JSON, nullable=True)   # List[dict] — structured experience
    ats_score         = Column(Float, nullable=False, default=0.0)
    keyword_matches   = Column(JSON, nullable=True)   # {"matched": [...], "missing": [...]}
    skill_gaps        = Column(JSON, nullable=True)   # {"matched": [...], "missing": [...], "underrepresented": [...]}
    suggestions       = Column(JSON, nullable=True)   # List[str]
    analyzed_at       = Column(DateTime, default=datetime.utcnow)

    # --- New columns added by Member 3 ---
    score_breakdown        = Column(JSON, nullable=True)
    # {"text_similarity": ..., "skill_match": ..., "resume_structure": ..., "completeness": ...}

    underrepresented_skills = Column(JSON, nullable=True)   # List[str]

    resume_issues          = Column(JSON, nullable=True)
    # List[{"type": ..., "section": ..., "severity": ..., "message": ...}]

    projects               = Column(JSON, nullable=True)    # List[dict]
    certifications         = Column(JSON, nullable=True)    # List[str]

    analysis_metadata      = Column(JSON, nullable=True)
    # {"target_role": ..., "analyzed_at": ..., "resume_format": ...}

    # --- Relationship (unchanged) ---
    session = relationship("Session", back_populates="resume_report")
