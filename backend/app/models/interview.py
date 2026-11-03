from sqlalchemy import Column, Integer, String, Boolean, Float, Text, JSON, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.database import Base


class InterviewSession(Base):
    """
    Module 3 AI/Human Interview Session.
    Links directly to candidate visit session (sessions.id).
    """
    __tablename__ = "interview_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False, index=True)
    mode = Column(String, nullable=False, default="ai")  # "ai" or "human"
    camera_opt_in = Column(Boolean, nullable=False, default=False)
    status = Column(String, nullable=False, default="pending")  # "pending", "in_progress", "finished"
    started_at = Column(DateTime, nullable=True)
    ended_at = Column(DateTime, nullable=True)

    # Relationships
    session = relationship("Session", back_populates="interview_sessions")
    questions = relationship("InterviewQuestion", back_populates="interview", cascade="all, delete-orphan", order_by="InterviewQuestion.order_index")
    answers = relationship("InterviewAnswer", back_populates="interview", cascade="all, delete-orphan")
    report = relationship("InterviewReport", back_populates="interview_session", uselist=False, cascade="all, delete-orphan")


class InterviewQuestion(Base):
    """
    Persisted interview questions generated per interview session.
    """
    __tablename__ = "interview_questions"

    id = Column(Integer, primary_key=True, index=True)
    interview_id = Column(Integer, ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_text = Column(Text, nullable=False)
    based_on = Column(String, nullable=True)  # "resume" or "job_description" or specific project
    type = Column(String, nullable=False, default="technical")  # "technical" or "behavioral"
    intent = Column(String, nullable=True)
    expected_points = Column(JSON, nullable=False, default=list)  # list[str]
    order_index = Column(Integer, nullable=False, default=0)

    # Relationships
    interview = relationship("InterviewSession", back_populates="questions")
    answers = relationship("InterviewAnswer", back_populates="question", cascade="all, delete-orphan")


class InterviewAnswer(Base):
    """
    Candidate spoken answer and independent multi-dimensional evaluator results.
    Score fields are nullable while background evaluations are running or if camera was opted out.
    """
    __tablename__ = "interview_answers"

    id = Column(Integer, primary_key=True, index=True)
    interview_id = Column(Integer, ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(Integer, ForeignKey("interview_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    is_follow_up = Column(Boolean, nullable=False, default=False)
    parent_answer_id = Column(Integer, ForeignKey("interview_answers.id", ondelete="SET NULL"), nullable=True)
    probe_type = Column(String, nullable=True)  # clarify, deepen, challenge, scenario, verify_resume, or None
    transcript = Column(Text, nullable=True)

    # Content Evaluator (0.0 to 10.0, nullable)
    content_score = Column(Float, nullable=True)
    content_reasoning = Column(Text, nullable=True)

    # Communication Evaluator (0.0 to 10.0, nullable)
    comm_score = Column(Float, nullable=True)
    comm_notes = Column(Text, nullable=True)

    # Speech Evaluator (JSON with score, wpm, filler_count, pitch_variation)
    speech_json = Column(JSON, nullable=True)

    # Visual Evaluator (JSON with score, eye_contact_pct, posture_stability, gesture_frequency)
    visual_json = Column(JSON, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    interview = relationship("InterviewSession", back_populates="answers")
    question = relationship("InterviewQuestion", back_populates="answers")
    parent_answer = relationship("InterviewAnswer", remote_side=[id], backref="follow_up_answers")
