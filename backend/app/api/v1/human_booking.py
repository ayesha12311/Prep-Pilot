"""Module 4 — Person 3 placeholder router: Candidate Booking.

Pre-registered by Person 1 in the Phase 1 Contracts PR so Person 3 can build
atomic booking logic without editing router.py or main.py.
Uses existing candidate JWT auth and session ownership enforcement.
"""
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends

from app.api.deps import get_current_user, get_owned_session
from app.models.session import Session as CandidateSession
from app.models.user import User
from app.schemas.human_contracts import (
    BookSlotRequest,
    HumanAPIError,
    HumanBookingResponse,
    HumanInterviewStatusEnum,
    SlotResponse,
)

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Booking"])


@router.get("/candidate/slots", response_model=List[SlotResponse])
def list_available_slots(
    user: User = Depends(get_current_user),
):
    """Stub: list open future slots available to candidates."""
    _ = user
    return []


@router.post(
    "/candidate/book/{session_id}",
    response_model=HumanBookingResponse,
    responses={
        400: {"model": HumanAPIError},
        404: {"model": HumanAPIError},
        409: {"model": HumanAPIError},
    },
)
def book_human_slot(
    session_id: int,
    payload: BookSlotRequest,
    owned_session: CandidateSession = Depends(get_owned_session),
):
    """Stub: book an available slot for the authenticated candidate's session."""
    now = datetime.now(timezone.utc)
    return HumanBookingResponse(
        human_interview_id=0,
        session_id=owned_session.id,
        slot_id=payload.slot_id,
        interviewer_id=0,
        purpose=payload.purpose,
        room_name="preppilot-stub-room",
        status=HumanInterviewStatusEnum.SCHEDULED,
        scheduled_start=now,
        created_at=now,
    )


@router.get(
    "/candidate/bookings/{session_id}",
    response_model=List[HumanBookingResponse],
    responses={404: {"model": HumanAPIError}},
)
def list_candidate_bookings(
    session_id: int,
    owned_session: CandidateSession = Depends(get_owned_session),
):
    """Stub: list bookings belonging to the authenticated candidate's session."""
    _ = owned_session
    return []


@router.post(
    "/candidate/bookings/{human_interview_id}/cancel",
    responses={
        400: {"model": HumanAPIError},
        403: {"model": HumanAPIError},
        404: {"model": HumanAPIError},
        409: {"model": HumanAPIError},
    },
)
def cancel_candidate_booking(
    human_interview_id: int,
    user: User = Depends(get_current_user),
):
    """Stub: cancel a scheduled booking before the configured cutoff window."""
    _ = user
    return {
        "human_interview_id": human_interview_id,
        "status": HumanInterviewStatusEnum.CANCELLED.value,
        "message": "Placeholder stub response (not yet implemented).",
    }
