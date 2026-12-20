"""Module 4 — Person 4 placeholder router: Live Interview Room.

Pre-registered by Person 1 in the Phase 1 Contracts PR so Person 4 can build
Jitsi room join and lifecycle endpoints without editing router.py or main.py.
Uses the interviewer stub dependency during Phase 1 so dual-participant room
endpoints remain testable before interviewer JWT auth lands in Phase 3.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends

from app.core.human_config import FEEDBACK_REMINDER_HOURS, JITSI_DOMAIN
from app.schemas.human_contracts import (
    HumanAPIError,
    HumanInterviewStatusEnum,
    RoomJoinResponse,
    RoomLifecycleResponse,
    RoomRoleEnum,
)
from app.services.human.stubs import get_current_interviewer

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Room"])


@router.get(
    "/room/{human_interview_id}",
    response_model=RoomJoinResponse,
    responses={
        400: {"model": HumanAPIError},
        403: {"model": HumanAPIError},
        404: {"model": HumanAPIError},
    },
)
def get_room_join_info(
    human_interview_id: int,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: verify participant & join window and return Jitsi room config."""
    return RoomJoinResponse(
        human_interview_id=human_interview_id,
        room_name="preppilot-stub-room",
        jitsi_domain=JITSI_DOMAIN,
        role=RoomRoleEnum.INTERVIEWER,
        display_name=interviewer["name"],
        status=HumanInterviewStatusEnum.SCHEDULED,
        scheduled_start=datetime.now(timezone.utc),
        jitsi_config={
            "disableRecording": True,
            "disableLocalRecording": True,
            "liveStreamingEnabled": False,
        },
    )


@router.post(
    "/room/{human_interview_id}/start",
    response_model=RoomLifecycleResponse,
    responses={403: {"model": HumanAPIError}, 404: {"model": HumanAPIError}},
)
def start_human_interview(
    human_interview_id: int,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: mark human interview in_progress on first join."""
    _ = interviewer
    return RoomLifecycleResponse(
        human_interview_id=human_interview_id,
        status=HumanInterviewStatusEnum.IN_PROGRESS,
        started_at=datetime.now(timezone.utc),
    )


@router.post(
    "/room/{human_interview_id}/end",
    response_model=RoomLifecycleResponse,
    responses={403: {"model": HumanAPIError}, 404: {"model": HumanAPIError}},
)
def end_human_interview(
    human_interview_id: int,
    interviewer: dict = Depends(get_current_interviewer),
):
    """Stub: interviewer ends call, marks completed, and sets feedback_due_at."""
    _ = interviewer
    ended_at = datetime.now(timezone.utc)
    return RoomLifecycleResponse(
        human_interview_id=human_interview_id,
        status=HumanInterviewStatusEnum.COMPLETED,
        ended_at=ended_at,
        feedback_due_at=ended_at + timedelta(hours=FEEDBACK_REMINDER_HOURS),
    )
