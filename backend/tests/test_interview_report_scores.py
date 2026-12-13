from datetime import datetime, timedelta
from unittest.mock import Mock

from app.models.profile import CandidateProfile

import pytest

from app.models.interview import InterviewAnswer, InterviewQuestion, InterviewSession
from app.models.interview_report import InterviewReport
from app.services import llm_service
from app.services.readiness_service import ReadinessService


@pytest.mark.parametrize("score, total, retrieved", [
    (None, None, None),
    (7.5, 75.0, 7.5),
    (0.0, 0.0, 0.0),
])
def test_interview_score_through_dashboard(client, db_session, monkeypatch, score, total, retrieved):
    generate = Mock(return_value={"strengths": [], "weaknesses": [], "advice": "Give an example."})
    monkeypatch.setattr(llm_service, "generate_json", generate)
    readiness = Mock(wraps=ReadinessService.calculate_overall_readiness)
    monkeypatch.setattr(ReadinessService, "calculate_overall_readiness", readiness)

    session_id = 42
    client.use_session(session_id)
    interview = InterviewSession(session_id=session_id, status="in_progress")
    question = InterviewQuestion(interview=interview, question_text="What is FIFO?")
    db_session.add(InterviewAnswer(
        interview=interview, question=question, transcript="I am unsure.",
        content_score=score, comm_score=score, speech_json=None, visual_json=None,
    ))
    db_session.commit()

    finish = client.post(f"/api/v1/interview/ai/{interview.id}/finish")
    assert finish.status_code == 200
    assert finish.json()["overall_score"] == score
    if score is None:
        generate.assert_not_called()
    db_session.expire_all()
    stored = db_session.get(InterviewReport, finish.json()["report_id"])
    assert (stored.overall_score, stored.total_score) == (score, total)

    dashboard = client.get(f"/api/v1/dashboard/{session_id}")
    assert dashboard.status_code == 200
    report = dashboard.json()["interview_report"]
    assert (report["overall_score"], report["total_score"]) == (score, total)
    readiness.assert_called_once()
    assert readiness.call_args.kwargs["interview_score"] == total

    response = client.get(f"/api/v1/interview/report/{session_id}")
    assert response.status_code == 200
    report = response.json()
    assert (report["overall_score"], report["total_score"]) == (retrieved, total)

    assert dashboard.json()["completed_modules_count"] == int(score is not None)


def test_second_attempt_and_follow_ups(client, db_session, monkeypatch):
    from app.api.v1 import interview as interview_routes

    session_id = 73
    client.use_session(session_id)
    monkeypatch.setattr(llm_service, "generate_json", Mock(return_value={"score": 7, "reasoning": "Good"}))
    monkeypatch.setattr(
        interview_routes,
        "decide_next",
        lambda q, a, h, c, d: (
            {
                "action": "follow_up",
                "probe_type": "clarify",
                "ack": "Okay.",
                "spoken_text": "Can you share more details?",
            }
            if d == 0
            else {
                "action": "next",
                "probe_type": None,
                "ack": "Got it.",
                "spoken_text": "Moving to the next question.",
            }
        ),
    )
    first = InterviewSession(session_id=session_id, status="in_progress")
    first.questions = [InterviewQuestion(question_text=text, order_index=i)
                       for i, text in enumerate(["Why?", "How?"])]
    db_session.add(first)
    db_session.commit()
    base = f"/api/v1/interview/ai/{first.id}"
    latest = f"/api/v1/interview/report/{session_id}"
    for question in first.questions:
        data = {"question_id": question.id, "answer_text": "An example"}
        assert client.post(base + "/answer", data={**data, "is_follow_up": True}).status_code == 409
        decision = client.post(base + "/answer", data=data).json()
        assert decision["action"] == "follow_up"
        assert client.post(base + "/answer", data={
            **data, "is_follow_up": True, "probe_type": decision["probe_type"],
            "answer_text": question.question_text + " details",
        }).status_code == 200
    original = client.post(base + "/finish").json()
    assert original["overall_score"] == 7
    report = client.get(latest).json()
    for question in report["per_question"]:
        follow, = question["follow_ups"]
        assert follow["transcript"] == question["question_text"] + " details"
        saved = db_session.get(InterviewAnswer, follow["answer_id"])
        assert saved.is_follow_up and saved.probe_type == "clarify"
        assert saved.parent_answer.question_id == question["question_id"]
        assert not saved.parent_answer.is_follow_up

    second = InterviewSession(session_id=session_id, status="in_progress")
    db_session.add(second)
    db_session.commit()
    assert client.get(latest).json()["status"] == "in_progress"
    dashboard = f"/api/v1/dashboard/{session_id}"
    assert client.get(dashboard).json()["interview_report"] is None
    finish = f"/api/v1/interview/ai/{second.id}/finish"
    result = client.post(finish).json()
    assert result["report_id"] != original["report_id"]
    assert client.post(finish).json()["report_id"] == result["report_id"]
    assert client.get(latest).json()["overall_score"] is None
    assert client.get(dashboard).json()["interview_report"]["total_score"] is None
    assert client.get(latest, params={"interview_id": first.id}).json()["id"] == original["report_id"]


def test_nullable_migration_preserves_rows_and_index():
    from sqlalchemy import create_engine, inspect
    from app.core.migrate_interview_scores import migrate

    database = create_engine("sqlite://")
    with database.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE interview_reports (id INTEGER PRIMARY KEY, total_score FLOAT NOT NULL)")
        conn.exec_driver_sql("CREATE INDEX by_score ON interview_reports(total_score)")
        conn.exec_driver_sql("INSERT INTO interview_reports VALUES (5, 0), (6, 80)")
    migrate(database)
    migrate(database)
    assert inspect(database).get_indexes("interview_reports")[0]["name"] == "by_score"
    with database.begin() as conn:
        conn.exec_driver_sql("INSERT INTO interview_reports VALUES (7, NULL)")
        assert conn.exec_driver_sql("SELECT * FROM interview_reports ORDER BY id").all() == [
            (5, 0), (6, 80), (7, None)
        ]


def test_assessment_header_uses_requested_attempt_and_owned_profile(client, db_session):
    session_id = 68
    user = client.use_session(session_id)
    start = datetime(2026, 4, 14, 10, 30)
    attempt = InterviewSession(session_id=session_id, status="finished", started_at=start,
                               ended_at=start + timedelta(seconds=125))
    db_session.add_all([
        CandidateProfile(session_id=session_id, user_id=user.id, target_role="Analyst", job_description="SQL"),
        InterviewReport(session_id=session_id, interview_session=attempt, mode="ai",
                        completed_at=start + timedelta(minutes=4)),
    ])
    db_session.commit()
    url = f"/api/v1/interview/report/{session_id}"
    result = client.get(url, params={"interview_id": attempt.id}).json()
    assert result["candidate_name"] == user.full_name
    assert result["target_role"] == "Analyst"
    assert result["started_at"] == start.isoformat()
    assert result["duration_seconds"] == 125
    assert result["id"] == attempt.report.id
    db_session.add(InterviewSession(session_id=session_id, status="in_progress"))
    db_session.commit()
    assert client.get(url).json()["duration_seconds"] is None
