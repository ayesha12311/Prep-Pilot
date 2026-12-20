"""Module 4 — Person 2 router: Interviewer Slots.

Registered by Person 1 in the Phase 1 Contracts PR (no router.py/main.py edits needed).

DEVELOPMENT-ONLY LIMITATION: interviewer identity comes from the
get_current_interviewer() stub (fixed interviewer_id=1, no token check), so
these endpoints are NOT authenticated. Real interviewer JWT/role auth is a
Phase 3 task. Do not expose this router publicly until then.
"""
from datetime import timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.human_interview import InterviewerSlot
from app.schemas.human_contracts import (
    HumanAPIError,
    SlotCreateRequest,
    SlotResponse,
    SlotStatusEnum,
    human_api_error,
)
from app.services.human import slot_service
from app.services.human.slot_service import SlotError
from app.services.human.stubs import get_current_interviewer

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Slots"])


def _to_response(slot: InterviewerSlot) -> SlotResponse:
    """Stored times are naive UTC; send them out as explicit UTC."""
    return SlotResponse(
        slot_id=slot.id,
        interviewer_id=slot.interviewer_id,
        start_time=slot.start_time.replace(tzinfo=timezone.utc),
        end_time=slot.end_time.replace(tzinfo=timezone.utc),
        status=SlotStatusEnum(slot.status),
        created_at=slot.created_at.replace(tzinfo=timezone.utc),
    )


@router.post(
    "/interviewer/slots",
    response_model=SlotResponse,
    responses={400: {"model": HumanAPIError}, 409: {"model": HumanAPIError}},
)
def create_interviewer_slot(
    payload: SlotCreateRequest,
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """Publish an open interviewer slot (future start, no overlap with own active slots)."""
    try:
        slot = slot_service.create_slot(
            db, interviewer["interviewer_id"], payload.start_time, payload.duration_minutes
        )
    except SlotError as exc:
        return human_api_error(exc.status_code, exc.message, exc.code)
    return _to_response(slot)


@router.get("/interviewer/slots", response_model=List[SlotResponse])
def list_interviewer_slots(
    status: Optional[SlotStatusEnum] = Query(default=None),
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """List slots owned by the current interviewer, soonest first."""
    slots = slot_service.list_slots(
        db, interviewer["interviewer_id"], status.value if status else None
    )
    return [_to_response(s) for s in slots]


@router.delete(
    "/interviewer/slots/{slot_id}",
    response_model=SlotResponse,
    responses={404: {"model": HumanAPIError}, 409: {"model": HumanAPIError}},
)
def cancel_interviewer_slot(
    slot_id: int,
    interviewer: dict = Depends(get_current_interviewer),
    db: Session = Depends(get_db),
):
    """Cancel an open slot. Booked or already-cancelled slots return 409."""
    try:
        slot = slot_service.cancel_slot(db, interviewer["interviewer_id"], slot_id)
    except SlotError as exc:
        return human_api_error(exc.status_code, exc.message, exc.code)
    return _to_response(slot)
