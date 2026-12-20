"""Module 4 — Person 5 hourly 48-hour feedback reminder job.

Ownership boundaries:
- Reads `HumanInterview.feedback_due_at` set by Person 4 on interview completion;
  never computes a separate deadline.
- Calls Person 2's `send_feedback_reminder(human_interview_id)` stub only;
  contains no SMTP, SendGrid, email templates, or notification logic.
- Does not register itself in `main.py`. Person 1 hooks `start_reminder_scheduler()`
  and `stop_reminder_scheduler()` into the FastAPI lifespan once `apscheduler`
  is added to `requirements.txt`.
"""
import logging
import threading
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import exists
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.human_interview import HumanFeedback, HumanInterview
from app.schemas.human_contracts import FeedbackStatusEnum, HumanInterviewStatusEnum
from app.schemas.human_feedback import ReminderJobResult
from app.services.human.stubs import send_feedback_reminder

logger = logging.getLogger(__name__)

REMINDER_JOB_ID = "m4_feedback_reminder_hourly"
REMINDER_INTERVAL_HOURS = 1

_job_lock = threading.Lock()
_scheduler_lock = threading.Lock()
_scheduler = None


def _to_naive_utc(value: Optional[datetime] = None) -> datetime:
    """Normalize a datetime to naive UTC matching SQLAlchemy DateTime columns."""
    dt = value if value is not None else datetime.now(timezone.utc)
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _supports_skip_locked(session: Session) -> bool:
    bind = session.get_bind()
    return bind is not None and bind.dialect.name not in {"sqlite"}


def _eligible_interviews_filter(now_utc: datetime):
    has_submitted_feedback = exists().where(
        HumanFeedback.human_interview_id == HumanInterview.id,
        HumanFeedback.status == FeedbackStatusEnum.SUBMITTED.value,
    )
    return (
        HumanInterview.status == HumanInterviewStatusEnum.COMPLETED.value,
        HumanInterview.feedback_due_at.isnot(None),
        HumanInterview.feedback_due_at <= now_utc,
        HumanInterview.reminder_sent_at.is_(None),
        ~has_submitted_feedback,
    )


def process_overdue_feedback_reminders(
    db: Optional[Session] = None,
    now: Optional[datetime] = None,
) -> ReminderJobResult:
    """Find overdue completed interviews without submitted feedback and remind once.

    Eligibility (all required):
    - `human_interviews.status == "completed"`
    - No `human_feedback` row with `status == "submitted"`
    - `human_interviews.feedback_due_at` is set and `<= now` (UTC)
    - `human_interviews.reminder_sent_at` is NULL

    Overlap protection:
    - Process-local non-blocking lock prevents concurrent ticks in the same worker.
    - On dialects that support row locking (e.g., PostgreSQL), locks rows with
      `FOR UPDATE SKIP LOCKED` while sending and marking `reminder_sent_at`.
    - Marks `reminder_sent_at` with a conditional `WHERE reminder_sent_at IS NULL`
      UPDATE only after `send_feedback_reminder` succeeds; failures leave it NULL
      so the next hourly run safely retries.
    """
    checked_at = _to_naive_utc(now)

    if not _job_lock.acquire(blocking=False):
        logger.info("Feedback reminder job skipped: previous execution is still running.")
        return ReminderJobResult(checked_at=checked_at, skipped_overlapping=True)

    owns_session = db is None
    session = SessionLocal() if owns_session else db
    sent_ids: List[int] = []
    failed_ids: List[int] = []
    eligible_count = 0

    try:
        candidate_ids = [
            row[0]
            for row in (
                session.query(HumanInterview.id)
                .filter(*_eligible_interviews_filter(checked_at))
                .order_by(HumanInterview.feedback_due_at.asc(), HumanInterview.id.asc())
                .all()
            )
        ]
        use_skip_locked = _supports_skip_locked(session)

        for interview_id in candidate_ids:
            savepoint = None if owns_session else session.begin_nested()
            try:
                query = session.query(HumanInterview).filter(
                    HumanInterview.id == interview_id,
                    *_eligible_interviews_filter(checked_at),
                )
                if use_skip_locked:
                    query = query.with_for_update(skip_locked=True)

                interview = query.first()
                if interview is None:
                    if savepoint is not None:
                        savepoint.rollback()
                    continue

                eligible_count += 1

                try:
                    # Call Person 2's notification stub. Only mark sent on success.
                    send_feedback_reminder(interview_id)
                except Exception:
                    failed_ids.append(interview_id)
                    logger.exception(
                        "Feedback reminder failed for human_interview_id=%s; leaving reminder_sent_at NULL for retry.",
                        interview_id,
                    )
                    if savepoint is not None:
                        savepoint.rollback()
                    else:
                        session.rollback()
                    continue

                sent_at = _to_naive_utc(now)
                updated = (
                    session.query(HumanInterview)
                    .filter(
                        HumanInterview.id == interview_id,
                        HumanInterview.reminder_sent_at.is_(None),
                    )
                    .update(
                        {HumanInterview.reminder_sent_at: sent_at},
                        synchronize_session=False,
                    )
                )
                if updated == 1:
                    if savepoint is not None:
                        savepoint.commit()
                    else:
                        session.commit()
                    sent_ids.append(interview_id)
                    logger.info(
                        "Feedback reminder sent and recorded for human_interview_id=%s at %s UTC.",
                        interview_id,
                        sent_at.isoformat(),
                    )
                else:
                    if savepoint is not None:
                        savepoint.rollback()
                    else:
                        session.rollback()
                    logger.warning(
                        "Feedback reminder already marked sent concurrently for human_interview_id=%s.",
                        interview_id,
                    )
            except Exception:
                if savepoint is not None and savepoint.is_active:
                    savepoint.rollback()
                elif owns_session:
                    session.rollback()
                raise

        return ReminderJobResult(
            checked_at=checked_at,
            skipped_overlapping=False,
            eligible_count=eligible_count,
            sent_count=len(sent_ids),
            failed_count=len(failed_ids),
            sent_interview_ids=sent_ids,
            failed_interview_ids=failed_ids,
        )
    finally:
        if owns_session:
            session.close()
        _job_lock.release()


def run_feedback_reminder_job() -> ReminderJobResult:
    """APScheduler entry point (opens and closes its own DB session)."""
    return process_overdue_feedback_reminders()


def create_reminder_scheduler():
    """Create the hourly APScheduler BackgroundScheduler instance."""
    try:
        from apscheduler.schedulers.background import BackgroundScheduler
    except ImportError as exc:
        raise RuntimeError(
            "APScheduler is not installed. Person 1 should add 'apscheduler>=3.10.0' "
            "to backend/requirements.txt and install it to enable the hourly reminder job."
        ) from exc

    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(
        run_feedback_reminder_job,
        trigger="interval",
        hours=REMINDER_INTERVAL_HOURS,
        id=REMINDER_JOB_ID,
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    return scheduler


def start_reminder_scheduler():
    """Start the hourly feedback reminder scheduler (idempotent)."""
    global _scheduler
    with _scheduler_lock:
        if _scheduler is not None and _scheduler.running:
            return _scheduler
        _scheduler = create_reminder_scheduler()
        _scheduler.start()
        logger.info(
            "Started Module 4 feedback reminder scheduler (job=%s, interval=%sh).",
            REMINDER_JOB_ID,
            REMINDER_INTERVAL_HOURS,
        )
        return _scheduler


def stop_reminder_scheduler() -> None:
    """Stop the hourly feedback reminder scheduler if running."""
    global _scheduler
    with _scheduler_lock:
        if _scheduler is not None:
            if _scheduler.running:
                _scheduler.shutdown(wait=False)
                logger.info("Stopped Module 4 feedback reminder scheduler.")
            _scheduler = None
