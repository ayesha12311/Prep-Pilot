"""Module 4 — Person 1 router: Candidate Human Interview Report.

Serves GET /api/v1/interview/human/report/{session_id} with candidate JWT auth
and session ownership enforcement. Returns a pending state until interviewer
feedback is submitted, then returns the completed human interview report.
"""
from typing import Optional

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.session import Session as CandidateSession
from app.models.user import User
from app.schemas.human_contracts import (
    HumanAPIError,
    HumanReportResponse,
    human_api_error,
)
from app.services.human.report_writer import (
    HumanReportError,
    get_human_report_for_session,
)

router = APIRouter(prefix="/interview/human", tags=["Human Interview — Report"])


@router.get(
    "/report/{session_id}",
    response_model=HumanReportResponse,
    responses={404: {"model": HumanAPIError}},
)
def get_human_interview_report(
    session_id: int,
    human_interview_id: Optional[int] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the latest submitted human interview report or pending state."""
    session = (
        db.query(CandidateSession)
        .filter(CandidateSession.id == session_id, CandidateSession.user_id == user.id)
        .first()
    )
    if not session:
        return human_api_error(
            status_code=status.HTTP_404_NOT_FOUND,
            message=f"Session with ID {session_id} not found.",
            code="SESSION_NOT_FOUND",
        )

    try:
        return get_human_report_for_session(
            db=db,
            session=session,
            user=user,
            human_interview_id=human_interview_id,
        )
    except HumanReportError as exc:
        return human_api_error(
            status_code=exc.status_code,
            message=exc.message,
            code=exc.code,
        )
