"""Phase 1 Foundation & Contracts tests for Module 4 (Human Interview)."""
import inspect
import sqlite3
from datetime import datetime, timedelta, timezone

from app.core import database, human_config
from app.main import app
from app.models.human_interview import HumanFeedback, HumanInterview, InterviewerSlot
from app.models.interview_report import InterviewReport
from app.models.session import Session as CandidateSession
from app.models.user import User
from app.services.human import stubs

BASE = "/api/v1/interview/human"


def test_human_config_defaults_and_env_override(monkeypatch):
    assert human_config.SLOT_DEFAULT_MIN == 30
    assert human_config.JOIN_EARLY_MIN == 10
    assert human_config.JOIN_GRACE_MIN == 15
    assert human_config.CANCEL_CUTOFF_HOURS == 2
    assert human_config.FEEDBACK_REMINDER_HOURS == 48
    assert human_config.AUTOSAVE_SECONDS == 12
    assert human_config.JITSI_DOMAIN == "meet.jit.si"

    monkeypatch.setenv("SLOT_DEFAULT_MIN", "45")
    monkeypatch.setenv("JITSI_DOMAIN", "jitsi.example.org")
    reloaded = human_config.HumanInterviewSettings(_env_file=None)
    assert reloaded.SLOT_DEFAULT_MIN == 45
    assert reloaded.JITSI_DOMAIN == "jitsi.example.org"


def test_models_crud_rebookable_slot_and_human_feedback_json(db_session):
    user = User(email="m4-cand@test.local", hashed_password="x", full_name="M4 Candidate")
    db_session.add(user)
    db_session.flush()
    cand_session = CandidateSession(user_id=user.id, session_token="m4-sess-tok")
    db_session.add(cand_session)
    db_session.flush()

    start = datetime.now(timezone.utc) + timedelta(days=1)
    slot = InterviewerSlot(
        interviewer_id=7,
        start_time=start,
        end_time=start + timedelta(minutes=30),
        status="open",
    )
    db_session.add(slot)
    db_session.flush()

    # First booking is cancelled; same slot_id must remain rebookable (no unique constraint).
    first_booking = HumanInterview(
        session_id=cand_session.id,
        slot_id=slot.id,
        interviewer_id=7,
        purpose="practice",
        room_name="preppilot-test-room-1",
        status="cancelled",
        scheduled_start=start,
    )
    second_booking = HumanInterview(
        session_id=cand_session.id,
        slot_id=slot.id,
        interviewer_id=7,
        purpose="actual",
        room_name="preppilot-test-room-2",
        status="completed",
        scheduled_start=start,
    )
    db_session.add_all([first_booking, second_booking])
    db_session.flush()

    fb = HumanFeedback(
        human_interview_id=second_booking.id,
        overall_rating=8,
        content_rating=8,
        communication_rating=9,
        strengths="Strong clarity",
        areas_to_improve="Edge cases",
        advice="Practice system tradeoffs",
        next_round="yes",
        status="submitted",
        submitted_at=datetime.now(timezone.utc),
    )
    db_session.add(fb)
    db_session.flush()

    report = InterviewReport(
        session_id=cand_session.id,
        mode="human",
        overall_score=8.0,
        speech_score=None,
        visual_score=None,
        human_feedback_json={
            "human_interview_id": second_booking.id,
            "content_rating": 8,
            "communication_rating": 9,
            "next_round": "yes",
            "purpose": "actual",
        },
    )
    db_session.add(report)
    db_session.commit()

    db_session.refresh(slot)
    db_session.refresh(second_booking)
    db_session.refresh(report)
    assert len(slot.human_interviews) == 2
    assert second_booking.feedback.overall_rating == 8
    assert report.mode == "human"
    assert report.speech_score is None
    assert report.visual_score is None
    assert report.human_feedback_json["next_round"] == "yes"


def test_ensure_sqlite_columns_adds_human_feedback_json(tmp_path, monkeypatch):
    db_file = tmp_path / "legacy_m4.db"
    conn = sqlite3.connect(db_file)
    conn.execute(
        "CREATE TABLE interview_reports (id INTEGER PRIMARY KEY, session_id INTEGER, mode VARCHAR)"
    )
    conn.execute("INSERT INTO interview_reports (id, session_id, mode) VALUES (1, 10, 'AI')")
    conn.commit()
    conn.close()

    monkeypatch.setattr(database.settings, "DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    database.ensure_sqlite_columns()

    conn = sqlite3.connect(db_file)
    cols = [row[1] for row in conn.execute("PRAGMA table_info(interview_reports)").fetchall()]
    rows = conn.execute("SELECT id, session_id, mode FROM interview_reports").fetchall()
    conn.close()

    assert "human_feedback_json" in cols
    assert rows == [(1, 10, "AI")]


def test_stub_signatures_and_return_shapes():
    assert list(inspect.signature(stubs.send_booking_confirmation).parameters) == ["human_interview_id"]
    assert list(inspect.signature(stubs.send_cancellation_notice).parameters) == ["human_interview_id"]
    assert list(inspect.signature(stubs.send_feedback_reminder).parameters) == ["human_interview_id"]
    assert list(inspect.signature(stubs.write_human_report).parameters) == ["human_interview_id"]
    assert list(inspect.signature(stubs.get_current_interviewer).parameters) == []

    assert stubs.send_booking_confirmation(12) is None
    assert stubs.send_cancellation_notice(12) is None
    assert stubs.send_feedback_reminder(12) is None

    row = stubs.write_human_report(12)
    assert row["mode"] == "human"
    assert row["speech_score"] is None
    assert row["visual_score"] is None
    assert row["human_feedback_json"]["human_interview_id"] == 12

    interviewer = stubs.get_current_interviewer()
    assert set(interviewer.keys()) == {"interviewer_id", "name", "email"}
    assert isinstance(interviewer["interviewer_id"], int)


def test_all_15_module4_routes_registered_in_openapi():
    paths = app.openapi()["paths"]
    expected = {
        (f"{BASE}/interviewer/slots", "post"),
        (f"{BASE}/interviewer/slots", "get"),
        (f"{BASE}/interviewer/slots/{{slot_id}}", "delete"),
        (f"{BASE}/candidate/slots", "get"),
        (f"{BASE}/candidate/book/{{session_id}}", "post"),
        (f"{BASE}/candidate/bookings/{{session_id}}", "get"),
        (f"{BASE}/candidate/bookings/{{human_interview_id}}/cancel", "post"),
        (f"{BASE}/room/{{human_interview_id}}", "get"),
        (f"{BASE}/room/{{human_interview_id}}/start", "post"),
        (f"{BASE}/room/{{human_interview_id}}/end", "post"),
        (f"{BASE}/interviewer/feedback/pending", "get"),
        (f"{BASE}/interviewer/feedback/{{human_interview_id}}", "get"),
        (f"{BASE}/interviewer/feedback/{{human_interview_id}}", "put"),
        (f"{BASE}/interviewer/feedback/{{human_interview_id}}/submit", "post"),
        (f"{BASE}/report/{{session_id}}", "get"),
    }
    for path, method in expected:
        assert path in paths, f"Missing route path: {path}"
        assert method in paths[path], f"Missing method {method.upper()} on {path}"


def test_candidate_endpoints_enforce_jwt_and_ownership(client):
    # Use session 42 to verify nothing hardcodes session_id = 1
    client.use_session(42)

    resp = client.get(f"{BASE}/candidate/slots")
    assert resp.status_code == 200 and resp.json() == []

    booked = client.post(f"{BASE}/candidate/book/42", json={"slot_id": 9, "purpose": "practice"})
    assert booked.status_code == 200
    assert booked.json()["session_id"] == 42
    assert booked.json()["purpose"] == "practice"

    assert client.get(f"{BASE}/candidate/bookings/42").status_code == 200
    assert client.post(f"{BASE}/candidate/bookings/9/cancel").status_code == 200

    report = client.get(f"{BASE}/report/42")
    assert report.status_code == 200
    assert report.json()["session_id"] == 42
    assert report.json()["status"] == "pending"
    assert report.json()["mode"] == "human"
    assert report.json()["speech_score"] is None
    assert report.json()["visual_score"] is None

    # Cross-user ownership returns 404
    client.use_session(99)
    assert client.get(f"{BASE}/report/42").status_code == 404
    assert client.get(f"{BASE}/candidate/bookings/42").status_code == 404
    assert client.post(f"{BASE}/candidate/book/42", json={"slot_id": 9, "purpose": "practice"}).status_code == 404

    # Missing JWT returns 401
    client.headers.pop("Authorization", None)
    assert client.get(f"{BASE}/candidate/slots").status_code == 401
    assert client.get(f"{BASE}/report/42").status_code == 401


def test_interviewer_and_room_stubs_work_without_candidate_jwt(client):
    client.headers.pop("Authorization", None)
    future_iso = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()

    assert client.get(f"{BASE}/interviewer/slots").status_code == 200
    created = client.post(f"{BASE}/interviewer/slots", json={"start_time": future_iso})
    assert created.status_code == 200 and created.json()["interviewer_id"] == 1
    assert client.delete(f"{BASE}/interviewer/slots/5").status_code == 200

    assert client.get(f"{BASE}/room/5").status_code == 200
    assert client.post(f"{BASE}/room/5/start").status_code == 200
    ended = client.post(f"{BASE}/room/5/end")
    assert ended.status_code == 200 and ended.json()["status"] == "completed"
    assert ended.json()["feedback_due_at"] is not None

    assert client.get(f"{BASE}/interviewer/feedback/pending").status_code == 200
    assert client.get(f"{BASE}/interviewer/feedback/5").status_code == 200
    assert client.put(f"{BASE}/interviewer/feedback/5", json={"overall_rating": 7}).status_code == 200
    submitted = client.post(
        f"{BASE}/interviewer/feedback/5/submit",
        json={
            "overall_rating": 8,
            "content_rating": 8,
            "communication_rating": 9,
            "strengths": "Clear answers",
            "areas_to_improve": "Edge cases",
            "advice": "Review indexing",
            "next_round": "yes",
        },
    )
    assert submitted.status_code == 200 and submitted.json()["status"] == "submitted"
