"""Module 4 (Human Interview) SQLAlchemy models.

Tables owned by Person 1:
- interviewer_slots
- human_interviews
- human_feedback
"""
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.core.database import Base


class InterviewerSlot(Base):
    __tablename__ = "interviewer_slots"

    id = Column(Integer, primary_key=True, index=True)
    # Plain indexed int during Phase 1 so seeded stub interviewer_id=1 works cleanly
    # until real interviewer JWT/role auth is integrated in Phase 3.
    interviewer_id = Column(Integer, nullable=False, index=True)
    start_time = Column(DateTime, nullable=False, index=True)  # UTC
    end_time = Column(DateTime, nullable=False)  # UTC
    status = Column(String(20), nullable=False, default="open", index=True)  # open | booked | cancelled
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    human_interviews = relationship("HumanInterview", back_populates="slot")


class HumanInterview(Base):
    __tablename__ = "human_interviews"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    # Not unique: a cancelled slot returns to "open" and can be booked again later.
    slot_id = Column(Integer, ForeignKey("interviewer_slots.id", ondelete="RESTRICT"), nullable=False, index=True)
    interviewer_id = Column(Integer, nullable=False, index=True)
    purpose = Column(String(20), nullable=False)  # practice | actual
    room_name = Column(String(128), nullable=False, unique=True, index=True)
    status = Column(
        String(20),
        nullable=False,
        default="scheduled",
        index=True,
    )  # scheduled | in_progress | completed | cancelled | no_show
    scheduled_start = Column(DateTime, nullable=False)  # UTC
    started_at = Column(DateTime, nullable=True)  # UTC
    ended_at = Column(DateTime, nullable=True)  # UTC
    feedback_due_at = Column(DateTime, nullable=True, index=True)  # UTC (ended_at + 48h)
    reminder_sent_at = Column(DateTime, nullable=True)  # UTC
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    slot = relationship("InterviewerSlot", back_populates="human_interviews")
    feedback = relationship(
        "HumanFeedback",
        back_populates="human_interview",
        uselist=False,
        cascade="all, delete-orphan",
    )


class HumanFeedback(Base):
    __tablename__ = "human_feedback"

    id = Column(Integer, primary_key=True, index=True)
    human_interview_id = Column(
        Integer,
        ForeignKey("human_interviews.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    overall_rating = Column(Integer, nullable=True)  # 1-10; required on submit
    content_rating = Column(Integer, nullable=True)  # 1-10; required on submit
    communication_rating = Column(Integer, nullable=True)  # 1-10; required on submit
    strengths = Column(Text, nullable=True)
    areas_to_improve = Column(Text, nullable=True)
    advice = Column(Text, nullable=True)
    next_round = Column(String(10), nullable=True)  # yes | no | maybe
    status = Column(String(20), nullable=False, default="draft")  # draft | submitted
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    submitted_at = Column(DateTime, nullable=True)  # UTC

    human_interview = relationship("HumanInterview", back_populates="feedback")
