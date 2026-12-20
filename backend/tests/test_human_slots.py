"""Module 4 Person 2: interviewer slot publishing tests."""
from datetime import datetime, timedelta, timezone

from app.models.human_interview import InterviewerSlot

BASE = "/api/v1/interview/human/interviewer/slots"


def _iso(hours=24, minutes=0):
    return (datetime.now(timezone.utc) + timedelta(hours=hours, minutes=minutes)).isoformat()


def test_create_slot_uses_default_duration_and_returns_utc(client):
    resp = client.post(BASE, json={"start_time": _iso(24)})
    assert resp.status_code == 200
    body = resp.json()
    assert body["slot_id"] > 0 and body["interviewer_id"] == 1 and body["status"] == "open"
    start = datetime.fromisoformat(body["start_time"].replace("Z", "+00:00"))
    end = datetime.fromisoformat(body["end_time"].replace("Z", "+00:00"))
    assert start.utcoffset() == timedelta(0)
    assert end - start == timedelta(minutes=30)


def test_create_slot_custom_duration_and_timezone_conversion(client, db_session):
    ist = timezone(timedelta(hours=5, minutes=30))
    local = datetime.now(ist) + timedelta(days=2)
    resp = client.post(BASE, json={"start_time": local.isoformat(), "duration_minutes": 60})
    assert resp.status_code == 200
    row = db_session.get(InterviewerSlot, resp.json()["slot_id"])
    expected = local.astimezone(timezone.utc).replace(tzinfo=None)
    assert row.start_time == expected
    assert row.end_time - row.start_time == timedelta(minutes=60)


def test_create_slot_rejects_past_start(client):
    resp = client.post(BASE, json={"start_time": _iso(-1)})
    assert resp.status_code == 400
    assert resp.json() == {"error": "Slot start time must be in the future.", "code": "SLOT_IN_PAST"}


def test_create_slot_rejects_invalid_duration(client):
    assert client.post(BASE, json={"start_time": _iso(24), "duration_minutes": 5}).status_code == 422
    assert client.post(BASE, json={"start_time": _iso(24), "duration_minutes": 500}).status_code == 422


def test_overlap_rejected_but_adjacent_and_cancelled_allowed(client):
    first = client.post(BASE, json={"start_time": _iso(48)}).json()  # 30 min
    clash = client.post(BASE, json={"start_time": _iso(48, 15)})
    assert clash.status_code == 409 and clash.json()["code"] == "SLOT_OVERLAP"

    adjacent = client.post(BASE, json={"start_time": first["end_time"]})
    assert adjacent.status_code == 200

    assert client.delete(f"{BASE}/{first['slot_id']}").status_code == 200
    reuse = client.post(BASE, json={"start_time": first["start_time"]})
    assert reuse.status_code == 200


def test_list_sorted_and_filtered_by_status(client, db_session):
    later = client.post(BASE, json={"start_time": _iso(72)}).json()
    sooner = client.post(BASE, json={"start_time": _iso(30)}).json()
    client.delete(f"{BASE}/{later['slot_id']}")

    ids = [s["slot_id"] for s in client.get(BASE).json()]
    assert ids == [sooner["slot_id"], later["slot_id"]]
    open_only = client.get(BASE, params={"status": "open"}).json()
    assert [s["slot_id"] for s in open_only] == [sooner["slot_id"]]
    assert client.get(BASE, params={"status": "bogus"}).status_code == 422


def test_list_excludes_other_interviewers(client, db_session):
    start = datetime.utcnow() + timedelta(days=3)
    db_session.add(InterviewerSlot(interviewer_id=99, start_time=start, end_time=start + timedelta(minutes=30), status="open"))
    db_session.commit()
    assert all(s["interviewer_id"] == 1 for s in client.get(BASE).json())
    assert [s for s in client.get(BASE).json() if s["interviewer_id"] == 99] == []


def test_cancel_open_slot_then_conflicts(client):
    slot = client.post(BASE, json={"start_time": _iso(24)}).json()
    cancelled = client.delete(f"{BASE}/{slot['slot_id']}")
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"
    again = client.delete(f"{BASE}/{slot['slot_id']}")
    assert again.status_code == 409 and again.json()["code"] == "SLOT_ALREADY_CANCELLED"


def test_cancel_booked_slot_is_refused(client, db_session):
    slot = client.post(BASE, json={"start_time": _iso(24)}).json()
    db_session.get(InterviewerSlot, slot["slot_id"]).status = "booked"
    db_session.commit()
    resp = client.delete(f"{BASE}/{slot['slot_id']}")
    assert resp.status_code == 409 and resp.json()["code"] == "SLOT_BOOKED"
    assert db_session.get(InterviewerSlot, slot["slot_id"]).status == "booked"


def test_cancel_unknown_or_foreign_slot_is_404(client, db_session):
    assert client.delete(f"{BASE}/424242").status_code == 404
    start = datetime.utcnow() + timedelta(days=4)
    other = InterviewerSlot(interviewer_id=99, start_time=start, end_time=start + timedelta(minutes=30), status="open")
    db_session.add(other)
    db_session.commit()
    resp = client.delete(f"{BASE}/{other.id}")
    assert resp.status_code == 404 and resp.json()["code"] == "SLOT_NOT_FOUND"
    assert db_session.get(InterviewerSlot, other.id).status == "open"
