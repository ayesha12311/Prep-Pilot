from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base

class Session(Base):
    __tablename__ = "sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    session_token = Column(String, unique=True, index=True, nullable=False)
    status = Column(String, default="active")  # active, completed, archived
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="sessions")
    profile = relationship("CandidateProfile", back_populates="session", uselist=False, cascade="all, delete-orphan")
    resume_report = relationship("ResumeReport", back_populates="session", uselist=False, cascade="all, delete-orphan")
    aptitude_results = relationship("AptitudeResult", back_populates="session", cascade="all, delete-orphan")
    interview_reports = relationship("InterviewReport", back_populates="session", cascade="all, delete-orphan")
    interview_sessions = relationship("InterviewSession", back_populates="session", cascade="all, delete-orphan")
