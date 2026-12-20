"""Module 4 — Person 2 placeholder router: Interviewer Slots.

Pre-registered by Person 1 in the Phase 1 Contracts PR so Person 2 can build
slot publishing logic without editing router.py or main.py.
"""
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends

from app.core.human_config import SLOT_DEFAULT_MIN
from app.schemas.human_contracts import (
    HumanAPIError,
    SlotCreateRequest,
    SlotResponse,
    SlotStatusEnum,
)
from app.services.human.stubs import get_current_interviewer

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Slots"])


@router.post(
    "/interviewer/slots",
    response_model=SlotResponse,
    responses={400: {"model": HumanAPIError}, 409: {"model": HumanAPIError}},
)
def create_interviewer_slot(
    payload: SlotCreateRequest,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: publish an open interviewer slot."""
    duration = payload.duration_minutes or SLOT_DEFAULT_MIN
    return SlotResponse(
        slot_id=0,
        interviewer_id=interviewer["interviewer_id"],
        start_time=payload.start_time,
        end_time=payload.start_time + timedelta(minutes=duration),
        status=SlotStatusEnum.OPEN,
        created_at=datetime.now(timezone.utc),
    )


@router.get("/interviewer/slots", response_model=List[SlotResponse])
def list_interviewer_slots(
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: list slots owned by the current interviewer."""
    _ = interviewer
    return []


@router.delete(
    "/interviewer/slots/{slot_id}",
    responses={404: {"model": HumanAPIError}, 409: {"model": HumanAPIError}},
)
def cancel_interviewer_slot(
    slot_id: int,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: cancel an open slot."""
    return {
        "slot_id": slot_id,
        "interviewer_id": interviewer["interviewer_id"],
        "status": SlotStatusEnum.CANCELLED.value,
        "message": "Placeholder stub response (not yet implemented).",
    }
