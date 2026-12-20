from datetime import datetime, timedelta

import pytest

from app.core.human_config import (
    FEEDBACK_REMINDER_HOURS, JITSI_DOMAIN, JOIN_EARLY_MIN, JOIN_GRACE_MIN,
)
from app.models.human_interview import HumanInterview, InterviewerSlot
from app.services.human import room_service

BASE = "/api/v1/interview/human/room"
NOW = datetime(2030, 5, 1, 12)
EARLY = timedelta(minutes=JOIN_EARLY_MIN)
GRACE = timedelta(minutes=JOIN_GRACE_MIN)
TICK = timedelta(seconds=1)


@pytest.fixture
def seed(client, db_session, monkeypatch):
    monkeypatch.setattr(room_service, "_utcnow", lambda: NOW)
    client.use_session(77)

    def create(status="scheduled", start=None, end=None, interviewer_id=1):
        end = end or NOW + timedelta(minutes=30)
        start = start or end - timedelta(minutes=30)
        slot = InterviewerSlot(
            interviewer_id=interviewer_id, start_time=start, end_time=end, status="booked",
        )
        db_session.add(slot)
        db_session.flush()
        interview = HumanInterview(
            session_id=77, slot_id=slot.id, interviewer_id=interviewer_id,
            room_name=f"test-room-{slot.id}", purpose="practice", status=status,
            scheduled_start=start,
            started_at=start if status in ("in_progress", "completed") else None,
            ended_at=end if status == "completed" else None,
        )
        db_session.add(interview)
        db_session.commit()
        db_session.refresh(interview)
        return interview

    return create


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    body = response.json()
    assert set(body) == {"error", "code"}
    assert body["code"] == code
    assert body["error"]


@pytest.mark.parametrize("caller", ["candidate", "anonymous", "invalid", "other_user"])
def test_open(client, seed, caller):
    row = seed()
    if caller == "anonymous":
        client.headers.pop("Authorization")
    elif caller == "invalid":
        client.headers["Authorization"] = "Bearer invalid"
    elif caller == "other_user":
        client.use_session(88)
    response = client.get(f"{BASE}/{row.id}")
    assert response.status_code == 200
    data = response.json()
    assert data["join_state"] == "open"
    assert data["role"] == ("candidate" if caller == "candidate" else "interviewer")
    assert data["display_name"] == ("User 77" if caller == "candidate" else "Demo Interviewer")
    assert data["room_name"] == row.room_name
    assert data["jitsi_domain"] == JITSI_DOMAIN
    assert data["server_time"] == NOW.isoformat()
    assert data["join_opens_at"] == (NOW - EARLY).isoformat()
    assert data["join_closes_at"] == (row.slot.end_time + GRACE).isoformat()
    assert data["jitsi_config"] == {
        "disableRecording": True, "disableLocalRecording": True, "liveStreamingEnabled": False,
    }


def test_before_open(client, seed):
    start = NOW + EARLY + TICK
    row = seed(start=start, end=start + timedelta(minutes=30))
    url = f"{BASE}/{row.id}"
    response = client.get(url)
    assert response.status_code == 200
    data = response.json()
    assert data["join_state"] == "not_open"
    for key in ("room_name", "jitsi_domain", "jitsi_config"):
        assert data[key] is None
    assert_error(client.post(url + "/start"), 409, "JOIN_WINDOW_NOT_OPEN")


def test_inclusive_boundaries(client, seed):
    for row in (seed(start=NOW + EARLY, end=NOW + EARLY + TICK), seed(end=NOW - GRACE)):
        assert client.get(f"{BASE}/{row.id}").json()["join_state"] == "open"


def test_live_join_info_after_close(client, seed):
    row = seed("in_progress", end=NOW - GRACE - TICK)
    response = client.get(f"{BASE}/{row.id}")
    assert response.status_code == 200
    data = response.json()
    assert data["join_state"] == "open"
    assert data["status"] == "in_progress"
    assert data["room_name"] == row.room_name
    assert data["jitsi_domain"] == JITSI_DOMAIN


def test_live_restart_after_close_preserves_start(client, db_session, seed):
    row = seed("in_progress", end=NOW - GRACE - TICK)
    original = row.started_at
    response = client.post(f"{BASE}/{row.id}/start")
    assert response.status_code == 200
    assert response.json()["status"] == "in_progress"
    assert response.json()["started_at"] == original.isoformat()
    db_session.refresh(row)
    assert row.started_at == original


@pytest.mark.parametrize("status,code", [
    ("scheduled", "INTERVIEW_NO_SHOW"),
    ("cancelled", "INTERVIEW_CANCELLED"), ("no_show", "INTERVIEW_NO_SHOW"),
    ("completed", "INTERVIEW_ENDED"),
])
def test_late_and_terminal(client, db_session, seed, status, code):
    row = seed(status, end=NOW - GRACE - TICK)
    url = f"{BASE}/{row.id}"
    assert_error(client.get(url), 409, code)
    db_session.refresh(row)
    assert row.status == ("no_show" if status == "scheduled" else status)
    assert_error(client.post(url + "/start"), 409, code)


def test_non_participant(client, seed, db_session):
    row = seed(interviewer_id=9, end=NOW - GRACE - TICK)
    client.use_session(88)
    url = f"{BASE}/{row.id}"
    for response in (client.get(url), client.post(url + "/start"), client.post(url + "/end")):
        assert_error(response, 403, "NOT_PARTICIPANT")
        assert row.room_name not in response.text
    client.headers.pop("Authorization")
    assert_error(client.get(url), 403, "NOT_PARTICIPANT")
    db_session.refresh(row)
    assert row.status == "scheduled"


def test_unknown(client, seed):
    assert_error(client.get(f"{BASE}/999999"), 404, "INTERVIEW_NOT_FOUND")


def test_lifecycle(client, seed, db_session, monkeypatch):
    row = seed()
    url = f"{BASE}/{row.id}"
    first = client.post(url + "/start")
    assert first.status_code == 200
    assert first.json()["status"] == "in_progress"
    assert first.json()["started_at"] == NOW.isoformat()
    assert_error(client.post(url + "/end"), 403, "NOT_INTERVIEWER")
    client.headers.pop("Authorization")
    ended = NOW + TICK
    monkeypatch.setattr(room_service, "_utcnow", lambda: ended)
    assert client.post(url + "/start").json() == first.json()
    result = client.post(url + "/end")
    assert result.status_code == 200
    data = result.json()
    assert data["status"] == "completed"
    assert data["ended_at"] == ended.isoformat()
    due = ended + timedelta(hours=FEEDBACK_REMINDER_HOURS)
    assert data["feedback_due_at"] == due.isoformat()
    monkeypatch.setattr(room_service, "_utcnow", lambda: ended + TICK)
    assert client.post(url + "/end").json() == data
    db_session.refresh(row)
    assert (row.started_at, row.ended_at, row.feedback_due_at) == (NOW, ended, due)
    assert row.slot.status == "booked"
    assert row.feedback is None and row.reminder_sent_at is None


@pytest.mark.parametrize("status,code", [
    ("scheduled", "INTERVIEW_NOT_STARTED"), ("cancelled", "INTERVIEW_CANCELLED"),
    ("no_show", "INTERVIEW_NO_SHOW"),
])
def test_end_rejected(client, seed, status, code):
    row = seed(status)
    client.headers.pop("Authorization")
    assert_error(client.post(f"{BASE}/{row.id}/end"), 409, code)


def test_interviewer_can_end_after_join_window_closes(client, seed):
    row = seed("in_progress", end=NOW - GRACE - TICK)
    client.headers.pop("Authorization")
    response = client.post(f"{BASE}/{row.id}/end")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "completed"
    assert data["ended_at"] == NOW.isoformat()
    assert data["feedback_due_at"] == (NOW + timedelta(hours=48)).isoformat()


def test_preserve_existing_times(client, seed, db_session):
    row = seed("in_progress")
    row.ended_at = NOW - TICK
    row.feedback_due_at = NOW + TICK
    db_session.commit()
    client.headers.pop("Authorization")
    response = client.post(f"{BASE}/{row.id}/end")
    assert response.status_code == 200
    db_session.refresh(row)
    assert row.ended_at == NOW - TICK and row.feedback_due_at == NOW + TICK


def test_mark_no_shows(seed, db_session):
    late = NOW - GRACE - TICK
    expired = [seed(end=late), seed(end=late)]
    boundary = seed(end=NOW - GRACE)
    others = {s: seed(s, end=late) for s in ("in_progress", "completed", "cancelled", "no_show")}
    assert room_service.mark_no_shows(db_session, NOW) == 2
    assert room_service.mark_no_shows(db_session) == 0
    assert all(row.status == "no_show" for row in expired)
    assert boundary.status == "scheduled"
    assert all(row.status == status for status, row in others.items())
