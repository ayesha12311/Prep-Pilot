"""Module 4 Person 2: notification tests. send_email is always mocked; no real mail is sent."""
from contextlib import contextmanager
from datetime import datetime, timedelta

import pytest

from app.models.human_interview import HumanFeedback, HumanInterview, InterviewerSlot
from app.models.session import Session as CandidateSession
from app.models.user import User
from app.services.human import notifications, stubs

REAL_SEND_EMAIL = notifications.send_email  # captured before the autouse mock replaces it


@pytest.fixture(autouse=True)
def outbox(monkeypatch):
    sent = []

    def fake_send(to, subject, body):
        sent.append({"to": to, "subject": subject, "body": body})
        return True

    monkeypatch.setattr(notifications, "send_email", fake_send)
    return sent


def _interview(db, n=1, status="completed", due_delta=timedelta(hours=-1), interviewer_id=1, ended=True):
    user = User(email=f"cand{n}@test.local", hashed_password="x", full_name=f"Cand {n}")
    db.add(user)
    db.flush()
    sess = CandidateSession(user_id=user.id, session_token=f"notif-{n}")
    db.add(sess)
    db.flush()
    start = datetime.utcnow() + timedelta(days=1)
    slot = InterviewerSlot(interviewer_id=interviewer_id, start_time=start, end_time=start + timedelta(minutes=30), status="booked")
    db.add(slot)
    db.flush()
    hi = HumanInterview(
        session_id=sess.id, slot_id=slot.id, interviewer_id=interviewer_id, purpose="practice",
        room_name=f"room-notif-{n}", status=status, scheduled_start=start,
        feedback_due_at=datetime.utcnow() + due_delta if ended else None,
    )
    db.add(hi)
    db.commit()
    return hi


def test_booking_confirmation_emails_candidate_and_interviewer(db_session, outbox):
    hi = _interview(db_session, status="scheduled")
    assert notifications.booking_confirmation(db_session, hi.id) == 2
    assert {m["to"] for m in outbox} == {"cand1@test.local", "interviewer@prep-pilot.local"}
    assert all("UTC" in m["body"] and f"/interview/human/room/{hi.id}" in m["body"] for m in outbox)


def test_cancellation_emails_both_and_missing_interview_is_safe(db_session, outbox):
    hi = _interview(db_session, status="cancelled")
    assert notifications.cancellation_notice(db_session, hi.id) == 2
    assert all("cancelled" in m["subject"] for m in outbox)
    outbox.clear()
    assert notifications.cancellation_notice(db_session, 999999) == 0
    assert notifications.booking_confirmation(db_session, 999999) == 0
    assert outbox == []


def test_unknown_interviewer_is_skipped_not_fatal(db_session, outbox):
    hi = _interview(db_session, status="scheduled", interviewer_id=55)
    assert notifications.booking_confirmation(db_session, hi.id) == 1
    assert [m["to"] for m in outbox] == ["cand1@test.local"]


def test_due_reminder_sent_once_and_marks_reminder_sent_at(db_session, outbox):
    hi = _interview(db_session)
    assert notifications.send_due_feedback_reminders(db_session) == [hi.id]
    db_session.refresh(hi)
    assert hi.reminder_sent_at is not None
    assert [m["to"] for m in outbox] == ["interviewer@prep-pilot.local"]

    # Duplicate prevention: second run sends nothing.
    assert notifications.send_due_feedback_reminders(db_session) == []
    assert notifications.feedback_reminder(db_session, hi.id) is False
    assert len(outbox) == 1


def test_not_yet_due_or_not_completed_is_not_reminded(db_session, outbox):
    _interview(db_session, n=1, due_delta=timedelta(hours=5))
    _interview(db_session, n=2, status="in_progress")
    _interview(db_session, n=3, status="scheduled", ended=False)
    assert notifications.send_due_feedback_reminders(db_session) == []
    assert outbox == []


def test_submitted_feedback_is_not_reminded(db_session, outbox):
    hi = _interview(db_session)
    db_session.add(HumanFeedback(human_interview_id=hi.id, status="submitted"))
    db_session.commit()
    assert notifications.send_due_feedback_reminders(db_session) == []
    assert outbox == []


def test_draft_feedback_still_gets_reminder(db_session, outbox):
    hi = _interview(db_session)
    db_session.add(HumanFeedback(human_interview_id=hi.id, status="draft"))
    db_session.commit()
    assert notifications.send_due_feedback_reminders(db_session) == [hi.id]


def test_failed_send_leaves_reminder_retryable(db_session, monkeypatch):
    hi = _interview(db_session)
    monkeypatch.setattr(notifications, "send_email", lambda *a: False)
    assert notifications.send_due_feedback_reminders(db_session) == []
    db_session.refresh(hi)
    assert hi.reminder_sent_at is None
    monkeypatch.setattr(notifications, "send_email", lambda *a: True)
    assert notifications.send_due_feedback_reminders(db_session) == [hi.id]


def test_explicit_now_controls_due_window(db_session):
    hi = _interview(db_session, due_delta=timedelta(hours=5))
    assert notifications.send_due_feedback_reminders(db_session) == []
    assert notifications.send_due_feedback_reminders(db_session, now=datetime.utcnow() + timedelta(hours=6)) == [hi.id]


def test_stub_entry_points_deliver_through_notifications(db_session, outbox, monkeypatch):
    @contextmanager
    def scope():
        yield db_session

    monkeypatch.setattr(notifications, "_session_scope", scope)
    hi = _interview(db_session, status="scheduled")
    assert stubs.send_booking_confirmation(hi.id) is None
    assert stubs.send_cancellation_notice(hi.id) is None
    assert stubs.send_feedback_reminder(hi.id) is None
    subjects = [m["subject"] for m in outbox]
    assert len(subjects) == 5  # 2 confirmation + 2 cancellation + 1 reminder
    db_session.refresh(hi)
    assert hi.reminder_sent_at is not None


def test_entry_points_never_raise(monkeypatch):
    @contextmanager
    def broken():
        raise RuntimeError("db down")
        yield

    monkeypatch.setattr(notifications, "_session_scope", broken)
    assert notifications.notify_booking_confirmation(1) is None
    assert notifications.notify_cancellation(1) is None
    assert notifications.notify_feedback_reminder(1) is None


def test_send_email_dev_mode_prints_and_provider_failure_returns_false(monkeypatch, capsys):
    monkeypatch.setattr(notifications.settings, "SENDGRID_API_KEY", "")
    monkeypatch.setattr(notifications.settings, "SMTP_HOST", "")
    assert REAL_SEND_EMAIL("a@b.c", "Subj", "Body") is True
    assert "Subj" in capsys.readouterr().out

    monkeypatch.setattr(notifications.settings, "SENDGRID_API_KEY", "fake-key")

    def boom(*a, **k):
        raise notifications.httpx.ConnectError("offline")

    monkeypatch.setattr(notifications.httpx, "post", boom)  # no network call is made
    assert REAL_SEND_EMAIL("a@b.c", "Subj", "Body") is False


def test_send_email_smtp_path_uses_mocked_smtp(monkeypatch):
    calls = {}

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            calls["host"] = host

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def starttls(self):
            calls["tls"] = True

        def login(self, user, pw):
            calls["login"] = user

        def send_message(self, msg):
            calls["to"] = msg["To"]

    monkeypatch.setattr(notifications.settings, "SENDGRID_API_KEY", "")
    monkeypatch.setattr(notifications.settings, "SMTP_HOST", "smtp.invalid")
    monkeypatch.setattr(notifications.settings, "SMTP_USER", "u")
    monkeypatch.setattr(notifications.smtplib, "SMTP", FakeSMTP)
    assert REAL_SEND_EMAIL("x@y.z", "S", "B") is True
    assert calls == {"host": "smtp.invalid", "tls": True, "login": "u", "to": "x@y.z"}
