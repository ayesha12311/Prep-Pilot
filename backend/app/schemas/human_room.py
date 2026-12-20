"""Live room response fields specific to the join window."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.human_contracts import HumanInterviewStatusEnum, RoomRoleEnum


class RoomJoinInfo(BaseModel):
    human_interview_id: int
    join_state: Literal["not_open", "open"]
    role: RoomRoleEnum
    display_name: str
    purpose: str
    status: HumanInterviewStatusEnum
    scheduled_start: datetime
    scheduled_end: datetime
    join_opens_at: datetime
    join_closes_at: datetime
    server_time: datetime
    room_name: str | None = None
    jitsi_domain: str | None = None
    jitsi_config: dict | None = None
