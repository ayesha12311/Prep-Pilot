"""Module 4 — Person 2: interviewer slot publishing rules.

All times are stored as naive UTC (the model uses naive DateTime columns).
Functions raise SlotError; the router converts it to the shared
{"error": ..., "code": ...} contract.
"""
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy.orm import Session

from app.core.human_config import SLOT_DEFAULT_MIN
from app.models.human_interview import InterviewerSlot
from app.schemas.human_contracts import SlotStatusEnum


class SlotError(Exception):
    def __init__(self, status_code: int, message: str, code: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.code = code


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_naive_utc(value: datetime) -> datetime:
    """Convert to naive UTC. A value with no timezone is taken to already be UTC."""
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def create_slot(
    db: Session, interviewer_id: int, start_time: datetime, duration_minutes: Optional[int]
) -> InterviewerSlot:
    start = to_naive_utc(start_time)
    if start <= _utcnow():
        raise SlotError(400, "Slot start time must be in the future.", "SLOT_IN_PAST")
    end = start + timedelta(minutes=duration_minutes or SLOT_DEFAULT_MIN)

    overlap = (
        db.query(InterviewerSlot)
        .filter(
            InterviewerSlot.interviewer_id == interviewer_id,
            InterviewerSlot.status != SlotStatusEnum.CANCELLED.value,
            InterviewerSlot.start_time < end,
            InterviewerSlot.end_time > start,
        )
        .first()
    )
    if overlap:
        raise SlotError(409, "This slot overlaps one of your existing slots.", "SLOT_OVERLAP")

    slot = InterviewerSlot(
        interviewer_id=interviewer_id,
        start_time=start,
        end_time=end,
        status=SlotStatusEnum.OPEN.value,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return slot


def list_slots(db: Session, interviewer_id: int, status: Optional[str] = None) -> List[InterviewerSlot]:
    query = db.query(InterviewerSlot).filter(InterviewerSlot.interviewer_id == interviewer_id)
    if status:
        query = query.filter(InterviewerSlot.status == status)
    return query.order_by(InterviewerSlot.start_time.asc(), InterviewerSlot.id.asc()).all()


def cancel_slot(db: Session, interviewer_id: int, slot_id: int) -> InterviewerSlot:
    slot = (
        db.query(InterviewerSlot)
        .filter(InterviewerSlot.id == slot_id, InterviewerSlot.interviewer_id == interviewer_id)
        .first()
    )
    if not slot:
        raise SlotError(404, "Slot not found.", "SLOT_NOT_FOUND")
    if slot.status == SlotStatusEnum.BOOKED.value:
        raise SlotError(409, "A booked slot cannot be cancelled here.", "SLOT_BOOKED")
    if slot.status == SlotStatusEnum.CANCELLED.value:
        raise SlotError(409, "Slot is already cancelled.", "SLOT_ALREADY_CANCELLED")
    slot.status = SlotStatusEnum.CANCELLED.value
    db.commit()
    db.refresh(slot)
    return slot
