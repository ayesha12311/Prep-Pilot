"""Live human interview room endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.api.deps import bearer_scheme, get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.human_contracts import HumanAPIError, RoomLifecycleResponse, human_api_error
from app.schemas.human_room import RoomJoinInfo
from app.services.human import room_service
from app.services.human.stubs import get_current_interviewer

router = APIRouter(
    prefix="/interview/human",
    tags=["Human Interview — Room"],
    responses={code: {"model": HumanAPIError} for code in (400, 403, 404, 409)},
)


def _optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if creds is None:
        return None
    try:
        return get_current_user(creds, db)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return None


@router.get("/room/{human_interview_id}", response_model=RoomJoinInfo)
def get_room_join_info(
    human_interview_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(_optional_user),
    interviewer: dict = Depends(get_current_interviewer),
):
    try:
        return room_service.get_join_info(db, human_interview_id, user, interviewer)
    except room_service.RoomError as exc:
        return human_api_error(exc.status_code, exc.message, exc.code)


@router.post("/room/{human_interview_id}/start", response_model=RoomLifecycleResponse)
def start_human_interview(
    human_interview_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(_optional_user),
    interviewer: dict = Depends(get_current_interviewer),
):
    try:
        return room_service.start_room(db, human_interview_id, user, interviewer)
    except room_service.RoomError as exc:
        return human_api_error(exc.status_code, exc.message, exc.code)


@router.post("/room/{human_interview_id}/end", response_model=RoomLifecycleResponse)
def end_human_interview(
    human_interview_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(_optional_user),
    interviewer: dict = Depends(get_current_interviewer),
):
    try:
        return room_service.end_room(db, human_interview_id, user, interviewer)
    except room_service.RoomError as exc:
        return human_api_error(exc.status_code, exc.message, exc.code)
