from sqlalchemy.orm import Session

from app.models.interview import InterviewSession
from app.models.interview_report import InterviewReport
from app.schemas.interview import InterviewReportResponse


def select_attempt(db: Session, session_id: int, interview_id: int | None = None):
    """Resolve the attempt before its report so an earlier score cannot mask a new start."""
    attempts = db.query(InterviewSession).filter_by(session_id=session_id)
    reports = db.query(InterviewReport).filter_by(session_id=session_id)
    if interview_id is not None:
        attempt = attempts.filter_by(id=interview_id).first()
        return attempt, reports.filter_by(interview_id=interview_id).first() if attempt else None

    attempt = attempts.order_by(InterviewSession.id.desc()).first()
    legacy = (reports.filter_by(interview_id=None)
              .order_by(InterviewReport.completed_at.desc(), InterviewReport.id.desc()).first())
    if not attempt:
        return None, legacy
    report = reports.filter_by(interview_id=attempt.id).first()
    latest = report.completed_at if report else attempt.started_at
    if legacy and legacy.completed_at and latest and legacy.completed_at > latest:
        return None, legacy
    return attempt, report


def report_response(report: InterviewReport) -> InterviewReportResponse:
    result = InterviewReportResponse.model_validate(report)
    if result.overall_score is None:
        if report.interview_id is not None:
            # Old AI reports could store a synthetic total despite missing evaluation.
            result.total_score = None
        elif result.total_score is not None:
            result.overall_score = min(10.0, max(0.0, round(result.total_score / 10.0, 1)))
    return result
