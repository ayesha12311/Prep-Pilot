"""Module 4 (Human Interview) report writer and candidate report retrieval.

Owned by Person 1. Writes submitted human feedback into the shared
`interview_reports` table (mode="human", speech_score=None, visual_score=None)
and serves candidate-scoped report or pending responses.
"""
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.human_interview import HumanFeedback, HumanInterview
from app.models.interview_report import InterviewReport
from app.models.session import Session as CandidateSession
from app.models.user import User
from app.schemas.human_contracts import (
    FeedbackStatusEnum,
    HumanInterviewStatusEnum,
    HumanModeEnum,
    HumanPurposeEnum,
    HumanReportResponse,
    NextRoundEnum,
)

_BULLET_PREFIX_RE = re.compile(r"^\s*(?:[-*•]+|\d+[.)])\s+")
_VALID_NEXT_ROUND = {member.value for member in NextRoundEnum}


class HumanReportError(Exception):
    """Domain error mapped to HumanAPIError JSON by the router."""

    def __init__(self, status_code: int, message: str, code: str):
        self.status_code = status_code
        self.message = message
        self.code = code
        super().__init__(message)


def _text_to_list(text: Optional[str]) -> List[str]:
    if not text:
        return []
    items: List[str] = []
    for raw_line in text.splitlines():
        cleaned = _BULLET_PREFIX_RE.sub("", raw_line).strip()
        if cleaned:
            items.append(cleaned)
    return items


def _duration_seconds(started_at: Optional[datetime], ended_at: Optional[datetime]) -> Optional[int]:
    if started_at and ended_at and ended_at >= started_at:
        return int((ended_at - started_at).total_seconds())
    return None


def _parse_purpose(value: Optional[str]) -> Optional[HumanPurposeEnum]:
    if not value:
        return None
    try:
        return HumanPurposeEnum(value)
    except ValueError:
        return None


def _parse_interview_status(value: Optional[str]) -> Optional[HumanInterviewStatusEnum]:
    if not value:
        return None
    try:
        return HumanInterviewStatusEnum(value)
    except ValueError:
        return None


def _parse_next_round(value: Optional[str]) -> Optional[NextRoundEnum]:
    if not value:
        return None
    try:
        return NextRoundEnum(value)
    except ValueError:
        return None


def _validate_submitted_feedback(feedback: HumanFeedback) -> None:
    for field_name in ("overall_rating", "content_rating", "communication_rating"):
        val = getattr(feedback, field_name)
        if not isinstance(val, int) or isinstance(val, bool) or val < 1 or val > 10:
            raise HumanReportError(
                status_code=400,
                message=f"Invalid {field_name}: must be an integer between 1 and 10.",
                code="INVALID_FEEDBACK_DATA",
            )
    if feedback.next_round not in _VALID_NEXT_ROUND:
        raise HumanReportError(
            status_code=400,
            message="Invalid next_round value: must be one of yes, no, or maybe.",
            code="INVALID_FEEDBACK_DATA",
        )


def _serialize_report_row(report: InterviewReport) -> Dict[str, Any]:
    return {
        "id": report.id,
        "session_id": report.session_id,
        "interview_id": report.interview_id,
        "mode": report.mode,
        "overall_score": report.overall_score,
        "total_score": report.total_score,
        "content_score": report.content_score,
        "communication_score": report.communication_score,
        "delivery_score": report.delivery_score,
        "strengths": list(report.strengths or []),
        "weaknesses": list(report.weaknesses or []),
        "advice": report.advice,
        "speech_score": report.speech_score,
        "visual_score": report.visual_score,
        "status": report.status,
        "human_feedback_json": report.human_feedback_json,
        "completed_at": report.completed_at,
        "created_at": report.created_at,
    }


def write_human_report(human_interview_id: int, db: Optional[Session] = None) -> Dict[str, Any]:
    """Read submitted feedback and upsert the candidate's latest human report row.

    Callable as `write_human_report(human_interview_id)` (opens its own session)
    or `write_human_report(human_interview_id, db=session)`.
    """
    owns_session = db is None
    session = SessionLocal() if owns_session else db
    try:
        interview = (
            session.query(HumanInterview)
            .filter(HumanInterview.id == human_interview_id)
            .first()
        )
        if not interview:
            raise HumanReportError(
                status_code=404,
                message=f"Human interview {human_interview_id} not found.",
                code="HUMAN_INTERVIEW_NOT_FOUND",
            )

        feedback = (
            session.query(HumanFeedback)
            .filter(HumanFeedback.human_interview_id == human_interview_id)
            .first()
        )
        if not feedback:
            raise HumanReportError(
                status_code=404,
                message=f"Feedback not found for human interview {human_interview_id}.",
                code="FEEDBACK_NOT_FOUND",
            )

        if feedback.status != FeedbackStatusEnum.SUBMITTED.value:
            raise HumanReportError(
                status_code=409,
                message="Feedback must be submitted before generating a report.",
                code="FEEDBACK_NOT_SUBMITTED",
            )

        _validate_submitted_feedback(feedback)

        strengths = _text_to_list(feedback.strengths)
        weaknesses = _text_to_list(feedback.areas_to_improve)
        advice_text = (feedback.advice or "").strip() or None
        feedback_json = {
            "human_interview_id": interview.id,
            "content_rating": int(feedback.content_rating),
            "communication_rating": int(feedback.communication_rating),
            "next_round": str(feedback.next_round),
            "purpose": str(interview.purpose),
        }
        completed_at = feedback.submitted_at or datetime.utcnow()

        # Idempotent upsert: one `mode="human"` row in `interview_reports` per session.
        report = (
            session.query(InterviewReport)
            .filter(
                InterviewReport.session_id == interview.session_id,
                InterviewReport.mode == HumanModeEnum.HUMAN.value,
            )
            .order_by(InterviewReport.id.desc())
            .first()
        )
        if report is None:
            report = InterviewReport(
                session_id=interview.session_id,
                interview_id=None,
                mode=HumanModeEnum.HUMAN.value,
            )
            session.add(report)

        report.interview_id = None  # FK references Module 3's interview_sessions, never human_interviews.
        report.mode = HumanModeEnum.HUMAN.value
        report.overall_score = round(float(feedback.overall_rating), 1)
        report.total_score = round(float(feedback.overall_rating) * 10.0, 1)
        report.content_score = round(float(feedback.content_rating), 1)
        report.communication_score = round(float(feedback.communication_rating), 1)
        report.delivery_score = 0.0
        report.strengths = strengths
        report.weaknesses = weaknesses
        report.advice = advice_text
        report.feedback = (feedback.advice or "").strip()
        report.suggestions = weaknesses
        report.speech_score = None
        report.visual_score = None
        report.per_question = None
        report.status = "completed"
        report.completed_at = completed_at
        report.human_feedback_json = feedback_json

        session.commit()
        session.refresh(report)
        return _serialize_report_row(report)
    finally:
        if owns_session:
            session.close()


def _response_from_report_row(
    report: InterviewReport,
    header: Dict[str, Any],
    interview: Optional[HumanInterview] = None,
) -> HumanReportResponse:
    fb_json = report.human_feedback_json if isinstance(report.human_feedback_json, dict) else {}
    return HumanReportResponse(
        id=report.id,
        session_id=report.session_id,
        human_interview_id=fb_json.get("human_interview_id") or (interview.id if interview else None),
        mode=HumanModeEnum.HUMAN,
        status="completed",
        interview_status=_parse_interview_status(interview.status) if interview else None,
        purpose=_parse_purpose(fb_json.get("purpose") or (interview.purpose if interview else None)),
        overall_score=report.overall_score,
        content_rating=fb_json.get("content_rating"),
        communication_rating=fb_json.get("communication_rating"),
        next_round=_parse_next_round(fb_json.get("next_round")),
        strengths=list(report.strengths or []),
        weaknesses=list(report.weaknesses or []),
        advice=report.advice,
        speech_score=None,
        visual_score=None,
        human_feedback_json=fb_json or None,
        candidate_name=header["candidate_name"],
        target_role=header["target_role"],
        scheduled_start=interview.scheduled_start if interview else None,
        started_at=interview.started_at if interview else None,
        ended_at=interview.ended_at if interview else None,
        duration_seconds=_duration_seconds(interview.started_at, interview.ended_at) if interview else None,
        completed_at=report.completed_at,
    )


def _response_from_submitted_feedback(
    interview: HumanInterview,
    feedback: HumanFeedback,
    header: Dict[str, Any],
) -> HumanReportResponse:
    fb_json = {
        "human_interview_id": interview.id,
        "content_rating": int(feedback.content_rating) if feedback.content_rating is not None else None,
        "communication_rating": int(feedback.communication_rating) if feedback.communication_rating is not None else None,
        "next_round": feedback.next_round,
        "purpose": interview.purpose,
    }
    return HumanReportResponse(
        id=None,
        session_id=interview.session_id,
        human_interview_id=interview.id,
        mode=HumanModeEnum.HUMAN,
        status="completed",
        interview_status=_parse_interview_status(interview.status),
        purpose=_parse_purpose(interview.purpose),
        overall_score=round(float(feedback.overall_rating), 1) if feedback.overall_rating is not None else None,
        content_rating=fb_json["content_rating"],
        communication_rating=fb_json["communication_rating"],
        next_round=_parse_next_round(feedback.next_round),
        strengths=_text_to_list(feedback.strengths),
        weaknesses=_text_to_list(feedback.areas_to_improve),
        advice=(feedback.advice or "").strip() or None,
        speech_score=None,
        visual_score=None,
        human_feedback_json=fb_json,
        candidate_name=header["candidate_name"],
        target_role=header["target_role"],
        scheduled_start=interview.scheduled_start,
        started_at=interview.started_at,
        ended_at=interview.ended_at,
        duration_seconds=_duration_seconds(interview.started_at, interview.ended_at),
        completed_at=feedback.submitted_at,
    )


def _pending_response(
    session_id: int,
    header: Dict[str, Any],
    interview: Optional[HumanInterview] = None,
    message: str = "Interviewer feedback is pending. This page will refresh automatically.",
) -> HumanReportResponse:
    return HumanReportResponse(
        id=None,
        session_id=session_id,
        human_interview_id=interview.id if interview else None,
        mode=HumanModeEnum.HUMAN,
        status="pending",
        interview_status=_parse_interview_status(interview.status) if interview else None,
        purpose=_parse_purpose(interview.purpose) if interview else None,
        overall_score=None,
        strengths=[],
        weaknesses=[],
        advice=None,
        speech_score=None,
        visual_score=None,
        human_feedback_json=None,
        candidate_name=header["candidate_name"],
        target_role=header["target_role"],
        scheduled_start=interview.scheduled_start if interview else None,
        started_at=interview.started_at if interview else None,
        ended_at=interview.ended_at if interview else None,
        duration_seconds=_duration_seconds(interview.started_at, interview.ended_at) if interview else None,
        completed_at=None,
        message=message,
    )


def get_human_report_for_session(
    db: Session,
    session: CandidateSession,
    user: User,
    human_interview_id: Optional[int] = None,
) -> HumanReportResponse:
    """Return the submitted human interview report or pending state for an owned session."""
    header = {
        "candidate_name": user.full_name,
        "target_role": session.profile.target_role if session.profile else None,
    }
    report = (
        db.query(InterviewReport)
        .filter(
            InterviewReport.session_id == session.id,
            InterviewReport.mode == HumanModeEnum.HUMAN.value,
        )
        .order_by(InterviewReport.id.desc())
        .first()
    )
    report_hi_id = (
        report.human_feedback_json.get("human_interview_id")
        if report and isinstance(report.human_feedback_json, dict)
        else None
    )

    if human_interview_id is not None:
        interview = (
            db.query(HumanInterview)
            .filter(
                HumanInterview.id == human_interview_id,
                HumanInterview.session_id == session.id,
            )
            .first()
        )
        if not interview:
            raise HumanReportError(
                status_code=404,
                message=f"Human interview {human_interview_id} not found.",
                code="HUMAN_INTERVIEW_NOT_FOUND",
            )
        if report and report_hi_id == interview.id:
            return _response_from_report_row(report, header, interview)
        if interview.feedback and interview.feedback.status == FeedbackStatusEnum.SUBMITTED.value:
            return _response_from_submitted_feedback(interview, interview.feedback, header)
        return _pending_response(session.id, header, interview)

    latest_interview = (
        db.query(HumanInterview)
        .filter(
            HumanInterview.session_id == session.id,
            HumanInterview.status != HumanInterviewStatusEnum.CANCELLED.value,
        )
        .order_by(HumanInterview.created_at.desc(), HumanInterview.id.desc())
        .first()
    )
    if latest_interview is not None:
        if report and report_hi_id == latest_interview.id:
            return _response_from_report_row(report, header, latest_interview)
        if latest_interview.feedback and latest_interview.feedback.status == FeedbackStatusEnum.SUBMITTED.value:
            if report and report_hi_id is None:
                return _response_from_report_row(report, header, latest_interview)
            return _response_from_submitted_feedback(latest_interview, latest_interview.feedback, header)
        return _pending_response(session.id, header, latest_interview)

    if report is not None:
        return _response_from_report_row(report, header)

    return _pending_response(
        session.id,
        header,
        message="No submitted human interview feedback yet.",
    )
