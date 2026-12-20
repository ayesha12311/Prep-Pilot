"""Module 4 — Person 5 tests: Interviewer Feedback API, Service, and 48h Reminder Job."""
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import pytest

from app.main import app
from app.models.human_interview import HumanFeedback, HumanInterview, InterviewerSlot
from app.models.interview_report import InterviewReport
from app.schemas.human_contracts import FeedbackDraftRequest, FeedbackSubmitRequest
from app.services.human import feedback_reminder_job, feedback_service
from app.services.human.feedback_service import HumanFeedbackError
from app.services.human.stubs import get_current_interviewer

BASE = "/api/v1/interview/human"

VALID_PAYLOAD = {
    "overall_rating": 8,
    "content_rating": 7,
    "communication_rating": 9,
    "strengths": "- Strong SQL fundamentals\n- Clear problem decomposition",
    "areas_to_improve": "- Discuss time complexity earlier",
    "advice": "Walk through edge cases before writing code.",
    "next_round": "yes",
}


def _naive_utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _seed_interview(
    db_session,
    session_id: int,
    *,
    interviewer_id: int = 1,
    status: str = "completed",
    purpose: str = "actual",
    feedback_due_offset_hours: float = 48.0,
    reminder_sent_at: datetime | None = None,
    suffix: str = "1",
) -> HumanInterview:
    now = _naive_utc_now()
    started = now - timedelta(hours=50)
    ended = now - timedelta(hours=49, minutes=30)
    slot = InterviewerSlot(
        interviewer_id=interviewer_id,
        start_time=started,
        end_time=ended,
        status="booked",
    )
    db_session.add(slot)
    db_session.flush()

    due_at = (
        ended + timedelta(hours=feedback_due_offset_hours)
        if status == "completed" and feedback_due_offset_hours is not None
        else None
    )
    interview = HumanInterview(
        session_id=session_id,
        slot_id=slot.id,
        interviewer_id=interviewer_id,
        purpose=purpose,
        room_name=f"preppilot-fb-test-{session_id}-{suffix}",
        status=status,
        scheduled_start=started,
        started_at=started if status in {"in_progress", "completed"} else None,
        ended_at=ended if status == "completed" else None,
        feedback_due_at=due_at,
        reminder_sent_at=reminder_sent_at,
        created_at=now,
    )
    db_session.add(interview)
    db_session.commit()
    db_session.refresh(interview)
    return interview


def _set_interviewer(interviewer_id: int, name: str = "Interviewer"):
    app.dependency_overrides[get_current_interviewer] = lambda: {
        "interviewer_id": interviewer_id,
        "name": name,
        "email": f"interviewer{interviewer_id}@prep-pilot.local",
    }


def _clear_interviewer_override():
    app.dependency_overrides.pop(get_current_interviewer, None)


def test_save_overwrite_and_load_feedback_draft(client, db_session):
    client.use_session(55)
    interview = _seed_interview(db_session, 55, interviewer_id=7, suffix="draft")
    _set_interviewer(7)
    try:
        # Before any draft exists -> 404 FEEDBACK_NOT_FOUND
        missing = client.get(f"{BASE}/interviewer/feedback/{interview.id}")
        assert missing.status_code == 404
        assert missing.json()["code"] == "FEEDBACK_NOT_FOUND"
        assert "error" in missing.json()

        # 1. Save initial draft
        first = client.put(
            f"{BASE}/interviewer/feedback/{interview.id}",
            json={
                "overall_rating": 6,
                "strengths": "Initial strengths",
                "next_round": "maybe",
            },
        )
        assert first.status_code == 200
        first_body = first.json()
        assert first_body["human_interview_id"] == interview.id
        assert first_body["status"] == "draft"
        assert first_body["overall_rating"] == 6
        assert first_body["content_rating"] is None
        assert first_body["strengths"] == "Initial strengths"
        assert first_body["next_round"] == "maybe"
        assert first_body["submitted_at"] is None

        # 2. Overwrite existing draft
        updated = client.put(
            f"{BASE}/interviewer/feedback/{interview.id}",
            json={
                "overall_rating": 8,
                "content_rating": 7,
                "communication_rating": 9,
                "strengths": "Updated strengths",
                "areas_to_improve": "Edge cases",
                "advice": "Practice dry runs",
                "next_round": "yes",
            },
        )
        assert updated.status_code == 200
        updated_body = updated.json()
        assert updated_body["id"] == first_body["id"]
        assert updated_body["status"] == "draft"
        assert updated_body["overall_rating"] == 8
        assert updated_body["content_rating"] == 7
        assert updated_body["communication_rating"] == 9
        assert updated_body["strengths"] == "Updated strengths"
        assert updated_body["next_round"] == "yes"

        # 3. Load saved draft
        loaded = client.get(f"{BASE}/interviewer/feedback/{interview.id}")
        assert loaded.status_code == 200
        assert loaded.json()["id"] == first_body["id"]
        assert loaded.json()["status"] == "draft"
        assert loaded.json()["overall_rating"] == 8
        assert loaded.json()["advice"] == "Practice dry runs"

        # Still appears in pending queue with feedback_status="draft"
        pending = client.get(f"{BASE}/interviewer/feedback/pending")
        assert pending.status_code == 200
        items = [p for p in pending.json() if p["human_interview_id"] == interview.id]
        assert len(items) == 1
        assert items[0]["session_id"] == 55
        assert items[0]["feedback_status"] == "draft"
    finally:
        _clear_interviewer_override()


@pytest.mark.parametrize("bad_rating", [0, -1, 11, 8.5, 8.0, True, False, "8"])
def test_reject_invalid_ratings(client, db_session, bad_rating):
    client.use_session(56)
    interview = _seed_interview(db_session, 56, interviewer_id=3, suffix=f"bad-{type(bad_rating).__name__}-{bad_rating}")
    _set_interviewer(3)
    try:
        draft_resp = client.put(
            f"{BASE}/interviewer/feedback/{interview.id}",
            json={"overall_rating": bad_rating},
        )
        assert draft_resp.status_code == 422

        submit_payload = {**VALID_PAYLOAD, "content_rating": bad_rating}
        submit_resp = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json=submit_payload,
        )
        assert submit_resp.status_code == 422
    finally:
        _clear_interviewer_override()


def test_reject_invalid_next_round_and_missing_or_blank_fields(client, db_session):
    client.use_session(57)
    interview = _seed_interview(db_session, 57, interviewer_id=4, suffix="val")
    _set_interviewer(4)
    try:
        # Missing required fields -> 422
        missing_resp = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json={"overall_rating": 7},
        )
        assert missing_resp.status_code == 422

        # Blank whitespace text -> 422
        blank_resp = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json={**VALID_PAYLOAD, "strengths": "   \n  "},
        )
        assert blank_resp.status_code == 422

        # Invalid next_round value -> 422
        bad_next = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json={**VALID_PAYLOAD, "next_round": "definitely"},
        )
        assert bad_next.status_code == 422

        # Service-level validation guard -> 400
        bad_dto = FeedbackSubmitRequest.model_construct(**{**VALID_PAYLOAD, "advice": "   "})
        with pytest.raises(HumanFeedbackError) as exc:
            feedback_service.submit_feedback(db_session, interview.id, 4, bad_dto)
        assert exc.value.status_code == 400
        assert exc.value.code == "VALIDATION_ERROR"

        bad_draft = FeedbackDraftRequest.model_construct(overall_rating=15)
        with pytest.raises(HumanFeedbackError) as draft_exc:
            feedback_service.save_feedback_draft(db_session, interview.id, 4, bad_draft)
        assert draft_exc.value.status_code == 400
        assert draft_exc.value.code == "INVALID_RATING"
    finally:
        _clear_interviewer_override()


def test_submit_valid_feedback_calls_report_writer_and_excludes_from_pending(
    client, db_session, monkeypatch
):
    client.use_session(58)
    interview = _seed_interview(db_session, 58, interviewer_id=9, purpose="actual", suffix="submit")
    _set_interviewer(9)
    mock_writer = MagicMock(return_value={"id": 101, "mode": "human"})
    monkeypatch.setattr(feedback_service, "write_human_report", mock_writer)
    try:
        resp = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json=VALID_PAYLOAD,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "submitted"
        assert body["submitted_at"] is not None
        assert body["overall_rating"] == 8
        assert body["content_rating"] == 7
        assert body["communication_rating"] == 9
        assert body["next_round"] == "yes"

        # Person 1's report writer was called once after successful submission
        mock_writer.assert_called_once()
        assert mock_writer.call_args.args[0] == interview.id

        # Submitted feedback is excluded from pending feedback
        pending = client.get(f"{BASE}/interviewer/feedback/pending")
        assert pending.status_code == 200
        assert all(p["human_interview_id"] != interview.id for p in pending.json())

        # Double submission is rejected with 409
        duplicate = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json=VALID_PAYLOAD,
        )
        assert duplicate.status_code == 409
        assert duplicate.json()["code"] == "FEEDBACK_ALREADY_SUBMITTED"
        assert "error" in duplicate.json()
        mock_writer.assert_called_once()

        # Editing submitted feedback via draft PUT is rejected with 409
        edit_resp = client.put(
            f"{BASE}/interviewer/feedback/{interview.id}",
            json={"overall_rating": 1},
        )
        assert edit_resp.status_code == 409
        assert edit_resp.json()["code"] == "FEEDBACK_ALREADY_SUBMITTED"
    finally:
        _clear_interviewer_override()


def test_submit_feedback_integrates_with_real_person1_report_writer(client, db_session):
    client.use_session(59)
    interview = _seed_interview(db_session, 59, interviewer_id=12, purpose="practice", suffix="realrw")
    _set_interviewer(12)
    try:
        resp = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json=VALID_PAYLOAD,
        )
        assert resp.status_code == 200

        report = (
            db_session.query(InterviewReport)
            .filter(InterviewReport.session_id == 59, InterviewReport.mode == "human")
            .first()
        )
        assert report is not None
        assert report.mode == "human"
        assert report.speech_score is None
        assert report.visual_score is None
        assert report.overall_score == 8.0
        assert report.human_feedback_json["human_interview_id"] == interview.id
        assert report.human_feedback_json["content_rating"] == 7
        assert report.human_feedback_json["communication_rating"] == 9
        assert report.human_feedback_json["next_round"] == "yes"
        assert report.human_feedback_json["purpose"] == "practice"
    finally:
        _clear_interviewer_override()


def test_unauthorized_interviewer_and_missing_interview(client, db_session):
    client.use_session(60)
    interview = _seed_interview(db_session, 60, interviewer_id=21, suffix="auth")
    _set_interviewer(99)  # Different interviewer
    try:
        # Pending list excludes another interviewer's interview
        pending = client.get(f"{BASE}/interviewer/feedback/pending")
        assert pending.status_code == 200
        assert all(p["human_interview_id"] != interview.id for p in pending.json())

        # GET / PUT / POST all return 403 FORBIDDEN_INTERVIEWER
        for resp in [
            client.get(f"{BASE}/interviewer/feedback/{interview.id}"),
            client.put(f"{BASE}/interviewer/feedback/{interview.id}", json={"overall_rating": 5}),
            client.post(f"{BASE}/interviewer/feedback/{interview.id}/submit", json=VALID_PAYLOAD),
        ]:
            assert resp.status_code == 403
            assert resp.json()["code"] == "FORBIDDEN_INTERVIEWER"
            assert "error" in resp.json()

        # Non-existent interview returns 404 HUMAN_INTERVIEW_NOT_FOUND
        missing = client.get(f"{BASE}/interviewer/feedback/999999")
        assert missing.status_code == 404
        assert missing.json()["code"] == "HUMAN_INTERVIEW_NOT_FOUND"
    finally:
        _clear_interviewer_override()


@pytest.mark.parametrize("status_val", ["scheduled", "in_progress", "cancelled", "no_show"])
def test_cannot_save_or_submit_before_interview_completed(client, db_session, status_val):
    client.use_session(61)
    interview = _seed_interview(
        db_session,
        61,
        interviewer_id=15,
        status=status_val,
        suffix=f"notdone-{status_val}",
    )
    _set_interviewer(15)
    try:
        draft_resp = client.put(
            f"{BASE}/interviewer/feedback/{interview.id}",
            json={"overall_rating": 7},
        )
        assert draft_resp.status_code == 400
        assert draft_resp.json()["code"] == "INTERVIEW_NOT_COMPLETED"

        submit_resp = client.post(
            f"{BASE}/interviewer/feedback/{interview.id}/submit",
            json=VALID_PAYLOAD,
        )
        assert submit_resp.status_code == 400
        assert submit_resp.json()["code"] == "INTERVIEW_NOT_COMPLETED"
    finally:
        _clear_interviewer_override()


def test_reminder_sent_for_overdue_only_once(client, db_session, monkeypatch):
    client.use_session(62)
    now = _naive_utc_now()

    # Eligible 1: overdue, no feedback row yet
    overdue_no_fb = _seed_interview(
        db_session, 62, interviewer_id=1, status="completed", feedback_due_offset_hours=0.1, suffix="rem1"
    )
    overdue_no_fb.feedback_due_at = now - timedelta(hours=1)

    # Eligible 2: overdue, draft feedback (still not submitted!)
    overdue_draft = _seed_interview(
        db_session, 62, interviewer_id=1, status="completed", feedback_due_offset_hours=0.1, suffix="rem2"
    )
    overdue_draft.feedback_due_at = now - timedelta(minutes=5)
    db_session.add(HumanFeedback(human_interview_id=overdue_draft.id, overall_rating=5, status="draft"))

    # Not eligible: due in the future
    not_due = _seed_interview(
        db_session, 62, interviewer_id=1, status="completed", feedback_due_offset_hours=48, suffix="rem3"
    )
    not_due.feedback_due_at = now + timedelta(hours=2)

    # Not eligible: overdue, but feedback already submitted
    already_submitted = _seed_interview(
        db_session, 62, interviewer_id=1, status="completed", feedback_due_offset_hours=0.1, suffix="rem4"
    )
    already_submitted.feedback_due_at = now - timedelta(hours=3)
    db_session.add(
        HumanFeedback(
            human_interview_id=already_submitted.id,
            **VALID_PAYLOAD,
            status="submitted",
            submitted_at=now - timedelta(hours=2),
        )
    )

    # Not eligible: already reminded
    already_reminded = _seed_interview(
        db_session,
        62,
        interviewer_id=1,
        status="completed",
        reminder_sent_at=now - timedelta(hours=1),
        suffix="rem5",
    )
    already_reminded.feedback_due_at = now - timedelta(hours=5)

    # Not eligible: not completed
    in_progress = _seed_interview(
        db_session, 62, interviewer_id=1, status="in_progress", suffix="rem6"
    )
    in_progress.feedback_due_at = now - timedelta(hours=4)

    db_session.commit()

    mock_send = MagicMock(return_value=None)
    monkeypatch.setattr(feedback_reminder_job, "send_feedback_reminder", mock_send)

    first_run = feedback_reminder_job.process_overdue_feedback_reminders(db=db_session, now=now)
    assert first_run.skipped_overlapping is False
    assert first_run.sent_count == 2
    assert first_run.failed_count == 0
    assert set(first_run.sent_interview_ids) == {overdue_no_fb.id, overdue_draft.id}

    called_ids = [call.args[0] for call in mock_send.call_args_list]
    assert set(called_ids) == {overdue_no_fb.id, overdue_draft.id}

    db_session.refresh(overdue_no_fb)
    db_session.refresh(overdue_draft)
    db_session.refresh(not_due)
    db_session.refresh(already_submitted)
    db_session.refresh(in_progress)
    assert overdue_no_fb.reminder_sent_at is not None
    assert overdue_draft.reminder_sent_at is not None
    assert not_due.reminder_sent_at is None
    assert already_submitted.reminder_sent_at is None
    assert in_progress.reminder_sent_at is None

    # Second run sends zero reminders (exactly once per interview)
    second_run = feedback_reminder_job.process_overdue_feedback_reminders(db=db_session, now=now)
    assert second_run.sent_count == 0
    assert second_run.eligible_count == 0
    assert mock_send.call_count == 2


def test_reminder_not_marked_sent_on_failure_and_retries_safely(client, db_session, monkeypatch):
    client.use_session(63)
    now = _naive_utc_now()

    failing = _seed_interview(db_session, 63, status="completed", suffix="fail1")
    failing.feedback_due_at = now - timedelta(hours=2)
    succeeding = _seed_interview(db_session, 63, status="completed", suffix="ok1")
    succeeding.feedback_due_at = now - timedelta(hours=1)
    db_session.commit()

    def flaky_sender(human_interview_id: int):
        if human_interview_id == failing.id:
            raise RuntimeError("SMTP temporarily unavailable")
        return None

    mock_send = MagicMock(side_effect=flaky_sender)
    monkeypatch.setattr(feedback_reminder_job, "send_feedback_reminder", mock_send)

    first_run = feedback_reminder_job.process_overdue_feedback_reminders(db=db_session, now=now)
    assert first_run.failed_count == 1
    assert first_run.failed_interview_ids == [failing.id]
    assert first_run.sent_count == 1
    assert first_run.sent_interview_ids == [succeeding.id]

    db_session.refresh(failing)
    db_session.refresh(succeeding)
    assert failing.reminder_sent_at is None
    assert succeeding.reminder_sent_at is not None

    # Retry succeeds and marks failing interview sent without re-sending succeeding
    mock_send.side_effect = None
    mock_send.reset_mock()
    retry_run = feedback_reminder_job.process_overdue_feedback_reminders(db=db_session, now=now)
    assert retry_run.sent_count == 1
    assert retry_run.sent_interview_ids == [failing.id]
    mock_send.assert_called_once_with(failing.id)

    db_session.refresh(failing)
    assert failing.reminder_sent_at is not None


def test_reminder_job_skips_overlapping_execution(db_session, monkeypatch):
    mock_send = MagicMock(return_value=None)
    monkeypatch.setattr(feedback_reminder_job, "send_feedback_reminder", mock_send)

    acquired = feedback_reminder_job._job_lock.acquire(blocking=False)
    assert acquired is True
    try:
        result = feedback_reminder_job.process_overdue_feedback_reminders(db=db_session)
        assert result.skipped_overlapping is True
        assert result.sent_count == 0
        mock_send.assert_not_called()
    finally:
        feedback_reminder_job._job_lock.release()
