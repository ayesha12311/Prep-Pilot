"""Phase 2 tests for Module 4 Person 1 Human Interview Report backend."""
from datetime import datetime, timedelta, timezone

import pytest

from app.models.human_interview import HumanFeedback, HumanInterview, InterviewerSlot
from app.models.interview_report import InterviewReport
from app.models.profile import CandidateProfile
from app.services.human import report_writer
from app.services.human.report_writer import HumanReportError, write_human_report

BASE = "/api/v1/interview/human"


def _seed_profile(db_session, session_id: int, user_id: int, role: str = "Backend Engineer"):
    profile = CandidateProfile(
        session_id=session_id,
        user_id=user_id,
        target_role=role,
        job_description="Build APIs and optimize SQL queries.",
    )
    db_session.add(profile)
    db_session.commit()
    return profile


def _seed_human_interview(
    db_session,
    session_id: int,
    *,
    purpose: str = "practice",
    status: str = "completed",
    room_suffix: str = "1",
    minutes_offset: int = 0,
) -> HumanInterview:
    now = datetime.now(timezone.utc) + timedelta(minutes=minutes_offset)
    started = now - timedelta(minutes=30)
    slot = InterviewerSlot(
        interviewer_id=10,
        start_time=started,
        end_time=now,
        status="booked",
    )
    db_session.add(slot)
    db_session.flush()

    interview = HumanInterview(
        session_id=session_id,
        slot_id=slot.id,
        interviewer_id=10,
        purpose=purpose,
        room_name=f"preppilot-report-test-{session_id}-{room_suffix}",
        status=status,
        scheduled_start=started,
        started_at=started if status in {"in_progress", "completed"} else None,
        ended_at=now if status == "completed" else None,
        feedback_due_at=now + timedelta(hours=48) if status == "completed" else None,
        created_at=now,
    )
    db_session.add(interview)
    db_session.commit()
    db_session.refresh(interview)
    return interview


def _seed_feedback(
    db_session,
    human_interview_id: int,
    *,
    status: str = "submitted",
    overall_rating: int = 8,
    content_rating: int = 8,
    communication_rating: int = 9,
    strengths: str = "- Clear architecture\n• Good SQL knowledge\n",
    areas_to_improve: str = "1. Watch edge cases\n* Improve pacing",
    advice: str = "Explain trade-offs before coding.",
    next_round: str = "yes",
) -> HumanFeedback:
    fb = HumanFeedback(
        human_interview_id=human_interview_id,
        overall_rating=overall_rating,
        content_rating=content_rating,
        communication_rating=communication_rating,
        strengths=strengths,
        areas_to_improve=areas_to_improve,
        advice=advice,
        next_round=next_round,
        status=status,
        submitted_at=datetime.now(timezone.utc) if status == "submitted" else None,
    )
    db_session.add(fb)
    db_session.commit()
    db_session.refresh(fb)
    return fb


def test_pending_report_states(client, db_session):
    user = client.use_session(77)
    _seed_profile(db_session, 77, user.id)

    # No human interviews yet -> pending
    empty_resp = client.get(f"{BASE}/report/77")
    assert empty_resp.status_code == 200
    body = empty_resp.json()
    assert body["session_id"] == 77
    assert body["mode"] == "human"
    assert body["status"] == "pending"
    assert body["overall_score"] is None
    assert body["speech_score"] is None
    assert body["visual_score"] is None
    assert body["target_role"] == "Backend Engineer"

    # Completed interview with no feedback -> pending
    interview = _seed_human_interview(db_session, 77, purpose="actual", room_suffix="a")
    no_fb_resp = client.get(f"{BASE}/report/77")
    assert no_fb_resp.status_code == 200
    no_fb = no_fb_resp.json()
    assert no_fb["status"] == "pending"
    assert no_fb["human_interview_id"] == interview.id
    assert no_fb["purpose"] == "actual"
    assert no_fb["interview_status"] == "completed"
    assert no_fb["speech_score"] is None
    assert no_fb["visual_score"] is None

    # Draft feedback -> still pending
    _seed_feedback(db_session, interview.id, status="draft")
    draft_resp = client.get(f"{BASE}/report/77")
    assert draft_resp.status_code == 200
    assert draft_resp.json()["status"] == "pending"
    assert draft_resp.json()["overall_score"] is None


def test_write_human_report_mapping_and_null_scores(client, db_session, monkeypatch):
    user = client.use_session(77)
    _seed_profile(db_session, 77, user.id, role="Platform Engineer")
    interview = _seed_human_interview(db_session, 77, purpose="actual", room_suffix="map")
    _seed_feedback(db_session, interview.id)

    result = write_human_report(interview.id, db=db_session)
    assert result["session_id"] == 77
    assert result["interview_id"] is None
    assert result["mode"] == "human"
    assert result["overall_score"] == 8.0
    assert result["total_score"] == 80.0
    assert result["content_score"] == 8.0
    assert result["communication_score"] == 9.0
    assert result["strengths"] == ["Clear architecture", "Good SQL knowledge"]
    assert result["weaknesses"] == ["Watch edge cases", "Improve pacing"]
    assert result["advice"] == "Explain trade-offs before coding."
    assert result["speech_score"] is None
    assert result["visual_score"] is None
    assert result["human_feedback_json"] == {
        "human_interview_id": interview.id,
        "content_rating": 8,
        "communication_rating": 9,
        "next_round": "yes",
        "purpose": "actual",
    }

    # Verify HTTP GET returns the completed report with enriched header and null speech/visual
    resp = client.get(f"{BASE}/report/77")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "completed"
    assert body["mode"] == "human"
    assert body["human_interview_id"] == interview.id
    assert body["overall_score"] == 8.0
    assert body["content_rating"] == 8
    assert body["communication_rating"] == 9
    assert body["next_round"] == "yes"
    assert body["purpose"] == "actual"
    assert body["strengths"] == ["Clear architecture", "Good SQL knowledge"]
    assert body["weaknesses"] == ["Watch edge cases", "Improve pacing"]
    assert body["advice"] == "Explain trade-offs before coding."
    assert body["speech_score"] is None
    assert body["visual_score"] is None
    assert body["candidate_name"] == user.full_name
    assert body["target_role"] == "Platform Engineer"
    assert body["duration_seconds"] == 1800

    # Also verify 1-argument signature write_human_report(human_interview_id)
    class _NonClosingSessionProxy:
        def __getattr__(self, name):
            return getattr(db_session, name)

        def close(self):
            pass

    monkeypatch.setattr(report_writer, "SessionLocal", lambda: _NonClosingSessionProxy())
    one_arg_result = write_human_report(interview.id)
    assert one_arg_result["id"] == result["id"]
    assert one_arg_result["mode"] == "human"


def test_write_human_report_errors_for_missing_and_draft_feedback(client, db_session):
    client.use_session(77)

    with pytest.raises(HumanReportError) as missing_hi:
        write_human_report(99999, db=db_session)
    assert missing_hi.value.status_code == 404
    assert missing_hi.value.code == "HUMAN_INTERVIEW_NOT_FOUND"

    interview = _seed_human_interview(db_session, 77, room_suffix="err1")
    with pytest.raises(HumanReportError) as missing_fb:
        write_human_report(interview.id, db=db_session)
    assert missing_fb.value.status_code == 404
    assert missing_fb.value.code == "FEEDBACK_NOT_FOUND"

    fb = _seed_feedback(db_session, interview.id, status="draft")
    with pytest.raises(HumanReportError) as draft_fb:
        write_human_report(interview.id, db=db_session)
    assert draft_fb.value.status_code == 409
    assert draft_fb.value.code == "FEEDBACK_NOT_SUBMITTED"

    # Invalid rating on submitted feedback -> 400
    fb.status = "submitted"
    fb.overall_rating = 11
    db_session.commit()
    with pytest.raises(HumanReportError) as bad_rating:
        write_human_report(interview.id, db=db_session)
    assert bad_rating.value.status_code == 400
    assert bad_rating.value.code == "INVALID_FEEDBACK_DATA"

    # Invalid next_round value -> 400
    fb.overall_rating = 7
    fb.next_round = "invalid"
    db_session.commit()
    with pytest.raises(HumanReportError) as bad_next:
        write_human_report(interview.id, db=db_session)
    assert bad_next.value.status_code == 400
    assert bad_next.value.code == "INVALID_FEEDBACK_DATA"


def test_idempotent_upsert_and_newer_pending_interview(client, db_session):
    client.use_session(77)

    # Existing AI report row must never be overwritten by human reports.
    ai_report = InterviewReport(
        session_id=77,
        mode="ai",
        overall_score=6.5,
        total_score=65.0,
        speech_score=7.0,
        visual_score=8.0,
        status="finished",
    )
    db_session.add(ai_report)
    db_session.commit()

    first_hi = _seed_human_interview(db_session, 77, purpose="practice", room_suffix="i1", minutes_offset=-60)
    fb1 = _seed_feedback(db_session, first_hi.id, overall_rating=7, content_rating=6, next_round="maybe")
    r1 = write_human_report(first_hi.id, db=db_session)

    # Re-calling write_human_report for the same interview updates in place (idempotent).
    fb1.overall_rating = 9
    fb1.advice = "Updated advice."
    db_session.commit()
    r1_again = write_human_report(first_hi.id, db=db_session)
    assert r1_again["id"] == r1["id"]
    assert r1_again["overall_score"] == 9.0
    assert r1_again["advice"] == "Updated advice."
    assert db_session.query(InterviewReport).filter_by(session_id=77, mode="human").count() == 1

    # A newer human interview without feedback returns pending (does not show stale score as new result).
    second_hi = _seed_human_interview(db_session, 77, purpose="actual", room_suffix="i2", minutes_offset=0)
    pending_resp = client.get(f"{BASE}/report/77")
    assert pending_resp.status_code == 200
    assert pending_resp.json()["status"] == "pending"
    assert pending_resp.json()["human_interview_id"] == second_hi.id

    # Querying the earlier interview explicitly still returns its submitted report.
    explicit_first = client.get(f"{BASE}/report/77?human_interview_id={first_hi.id}")
    assert explicit_first.status_code == 200
    assert explicit_first.json()["status"] == "completed"
    assert explicit_first.json()["overall_score"] == 9.0

    # Submitting the second interview updates the single human report row cleanly.
    _seed_feedback(db_session, second_hi.id, overall_rating=8, content_rating=8, next_round="yes")
    r2 = write_human_report(second_hi.id, db=db_session)
    assert r2["id"] == r1["id"]
    assert r2["human_feedback_json"]["human_interview_id"] == second_hi.id
    assert r2["overall_score"] == 8.0
    assert db_session.query(InterviewReport).filter_by(session_id=77, mode="human").count() == 1

    # AI row untouched
    db_session.refresh(ai_report)
    assert ai_report.mode == "ai"
    assert ai_report.overall_score == 6.5
    assert ai_report.speech_score == 7.0
    assert ai_report.visual_score == 8.0


def test_report_auth_ownership_and_missing_human_interview_id(client, db_session):
    client.use_session(77)
    interview = _seed_human_interview(db_session, 77, room_suffix="own")
    _seed_feedback(db_session, interview.id)
    write_human_report(interview.id, db=db_session)

    # Another user cannot read session 77's report or probe its human_interview_id.
    client.use_session(88)
    cross_session = client.get(f"{BASE}/report/77")
    assert cross_session.status_code == 404
    assert cross_session.json()["code"] == "SESSION_NOT_FOUND"

    cross_interview = client.get(f"{BASE}/report/88?human_interview_id={interview.id}")
    assert cross_interview.status_code == 404
    assert cross_interview.json()["code"] == "HUMAN_INTERVIEW_NOT_FOUND"

    # Unauthenticated request rejected with 401.
    client.headers.pop("Authorization", None)
    assert client.get(f"{BASE}/report/77").status_code == 401
