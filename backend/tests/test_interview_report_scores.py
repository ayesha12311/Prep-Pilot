from unittest.mock import Mock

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
    session_id = 73
    client.use_session(session_id)
    monkeypatch.setattr(llm_service, "generate_json", Mock(return_value={"score": 7, "reasoning": "Good"}))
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
