"""Module 4 — Person 2: email notifications for human interviews.

Public entry points (called through app.services.human.stubs, whose
signatures Person 3/4 import):
    notify_booking_confirmation(id), notify_cancellation(id), notify_feedback_reminder(id)

Delivery: SendGrid if SENDGRID_API_KEY is set, else SMTP if SMTP_HOST is set,
else the message is printed to the terminal (development). These functions
never raise: a failed email must not break booking or cancellation.

SCHEDULING IS PENDING: send_due_feedback_reminders() is a plain callable. Nothing
calls it automatically yet; run it from cron / a scheduler / an admin endpoint.

DEVELOPMENT-ONLY LIMITATION: interviewer identity is the stub from
stubs.get_current_interviewer(), so interviewer emails go to a placeholder
address until real interviewer accounts exist (Phase 3).
"""
import logging
import smtplib
from contextlib import contextmanager
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import parseaddr
from typing import Iterator, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.human_interview import HumanInterview
from app.models.session import Session as CandidateSession
from app.models.user import User

logger = logging.getLogger(__name__)

Recipient = Tuple[str, str]  # (email, display name)


# ---------------------------------------------------------------------------
# Delivery
# ---------------------------------------------------------------------------

def send_email(to_email: str, subject: str, body: str) -> bool:
    """Send one plain-text email. Returns True if delivered or printed to the
    terminal (dev mode), False if a configured provider failed. Never raises."""
    try:
        if settings.SENDGRID_API_KEY:
            from_name, from_email = parseaddr(settings.EMAIL_FROM)
            res = httpx.post(
                "https://api.sendgrid.com/v3/mail/send",
                headers={"Authorization": f"Bearer {settings.SENDGRID_API_KEY}"},
                json={
                    "personalizations": [{"to": [{"email": to_email}]}],
                    "from": {"email": from_email, "name": from_name or "Prep-Pilot"},
                    "subject": subject,
                    "content": [{"type": "text/plain", "value": body}],
                },
                timeout=10,
            )
            res.raise_for_status()
            return True
        if settings.SMTP_HOST:
            msg = EmailMessage()
            msg["From"] = settings.EMAIL_FROM
            msg["To"] = to_email
            msg["Subject"] = subject
            msg.set_content(body)
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as smtp:
                if settings.SMTP_USE_TLS:
                    smtp.starttls()
                if settings.SMTP_USER:
                    smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                smtp.send_message(msg)
            return True
        print(f"\n[DEV] Email to {to_email}\nSubject: {subject}\n{body}\n")
        return True
    except Exception as exc:  # noqa: BLE001 - email must never break the caller
        logger.warning("Email to %s failed: %s", to_email, exc)
        return False


# ---------------------------------------------------------------------------
# Templates
# ---------------------------------------------------------------------------

def _fmt(value: Optional[datetime]) -> str:
    return value.strftime("%d %b %Y, %H:%M UTC") if value else "to be confirmed"


def _room_link(human_interview_id: int) -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}/interview/human/room/{human_interview_id}"


def render_booking_confirmation(hi: HumanInterview, name: str, role: str) -> Tuple[str, str]:
    subject = "Prep-Pilot: your human interview is confirmed"
    who = "candidate" if role == "candidate" else "interviewer"
    body = (
        f"Hello {name},\n\n"
        f"A {hi.purpose} interview has been scheduled (you are the {who}).\n"
        f"When: {_fmt(hi.scheduled_start)}\n"
        f"Join: {_room_link(hi.id)}\n\n"
        "You can join from 10 minutes before the start time.\n"
    )
    return subject, body


def render_cancellation(hi: HumanInterview, name: str) -> Tuple[str, str]:
    subject = "Prep-Pilot: a human interview was cancelled"
    body = (
        f"Hello {name},\n\n"
        f"The {hi.purpose} interview scheduled for {_fmt(hi.scheduled_start)} has been cancelled.\n"
        "No further action is needed.\n"
    )
    return subject, body


def render_feedback_reminder(hi: HumanInterview, name: str) -> Tuple[str, str]:
    subject = "Prep-Pilot: please submit your interview feedback"
    body = (
        f"Hello {name},\n\n"
        f"Your feedback for the interview held on {_fmt(hi.scheduled_start)} is still outstanding.\n"
        f"Submit it here: {settings.FRONTEND_URL.rstrip('/')}/interview/human/feedback/{hi.id}\n"
    )
    return subject, body


# ---------------------------------------------------------------------------
# Recipients
# ---------------------------------------------------------------------------

def _candidate_contact(db: Session, hi: HumanInterview) -> Optional[Recipient]:
    row = (
        db.query(User.email, User.full_name)
        .join(CandidateSession, CandidateSession.user_id == User.id)
        .filter(CandidateSession.id == hi.session_id)
        .first()
    )
    if not row or not row[0]:
        return None
    return row[0], row[1] or "Candidate"


def _interviewer_contact(interviewer_id: int) -> Optional[Recipient]:
    # DEV-ONLY: only the stub interviewer exists until Phase 3 interviewer accounts.
    from app.services.human.stubs import get_current_interviewer

    identity = get_current_interviewer()
    if identity.get("interviewer_id") != interviewer_id or not identity.get("email"):
        return None
    return identity["email"], identity.get("name") or "Interviewer"


def _get(db: Session, human_interview_id: int) -> Optional[HumanInterview]:
    return db.query(HumanInterview).filter(HumanInterview.id == human_interview_id).first()


# ---------------------------------------------------------------------------
# Notifications (take a db session so they are directly testable)
# ---------------------------------------------------------------------------

def booking_confirmation(db: Session, human_interview_id: int) -> int:
    """Email candidate and interviewer. Returns the number of emails delivered."""
    hi = _get(db, human_interview_id)
    if not hi:
        logger.warning("Booking confirmation skipped: human interview %s not found", human_interview_id)
        return 0
    sent = 0
    for contact, role in ((_candidate_contact(db, hi), "candidate"), (_interviewer_contact(hi.interviewer_id), "interviewer")):
        if contact:
            subject, body = render_booking_confirmation(hi, contact[1], role)
            sent += send_email(contact[0], subject, body)
    return sent


def cancellation_notice(db: Session, human_interview_id: int) -> int:
    hi = _get(db, human_interview_id)
    if not hi:
        logger.warning("Cancellation notice skipped: human interview %s not found", human_interview_id)
        return 0
    sent = 0
    for contact in (_candidate_contact(db, hi), _interviewer_contact(hi.interviewer_id)):
        if contact:
            subject, body = render_cancellation(hi, contact[1])
            sent += send_email(contact[0], subject, body)
    return sent


def feedback_reminder(db: Session, human_interview_id: int) -> bool:
    """Send the single feedback reminder. Returns True only if one was sent now.
    A second call is a no-op because reminder_sent_at is set after delivery."""
    hi = _get(db, human_interview_id)
    if not hi or hi.reminder_sent_at is not None:
        return False
    if hi.feedback is not None and hi.feedback.status == "submitted":
        return False
    contact = _interviewer_contact(hi.interviewer_id)
    if not contact:
        return False
    subject, body = render_feedback_reminder(hi, contact[1])
    if not send_email(contact[0], subject, body):
        return False  # leave reminder_sent_at empty so a later run retries
    hi.reminder_sent_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return True


def send_due_feedback_reminders(db: Session, now: Optional[datetime] = None) -> List[int]:
    """Send reminders for completed interviews whose feedback_due_at has passed,
    feedback is not submitted and no reminder was sent yet. Returns the ids reminded.
    NOT scheduled automatically: call it from cron or an admin job."""
    now = now or datetime.now(timezone.utc).replace(tzinfo=None)
    due = (
        db.query(HumanInterview)
        .filter(
            HumanInterview.status == "completed",
            HumanInterview.feedback_due_at.isnot(None),
            HumanInterview.feedback_due_at <= now,
            HumanInterview.reminder_sent_at.is_(None),
        )
        .order_by(HumanInterview.feedback_due_at.asc())
        .all()
    )
    return [hi.id for hi in due if feedback_reminder(db, hi.id)]


# ---------------------------------------------------------------------------
# Entry points used by stubs.py (id only; own session; never raise)
# ---------------------------------------------------------------------------

@contextmanager
def _session_scope() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def notify_booking_confirmation(human_interview_id: int) -> None:
    try:
        with _session_scope() as db:
            booking_confirmation(db, human_interview_id)
    except Exception:  # noqa: BLE001
        logger.exception("Booking confirmation failed for human interview %s", human_interview_id)


def notify_cancellation(human_interview_id: int) -> None:
    try:
        with _session_scope() as db:
            cancellation_notice(db, human_interview_id)
    except Exception:  # noqa: BLE001
        logger.exception("Cancellation notice failed for human interview %s", human_interview_id)


def notify_feedback_reminder(human_interview_id: int) -> None:
    try:
        with _session_scope() as db:
            feedback_reminder(db, human_interview_id)
    except Exception:  # noqa: BLE001
        logger.exception("Feedback reminder failed for human interview %s", human_interview_id)
