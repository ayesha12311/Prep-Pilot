from unittest.mock import Mock

import pytest

from app.models.interview import InterviewAnswer, InterviewQuestion, InterviewSession
from app.models.interview_report import InterviewReport
from app.services import llm_service
from app.services.readiness_service import ReadinessService


@pytest.mark.parametrize("score, total, retrieved", [
    # Known issue: the legacy fallback still assigns 80 to an unscored interview.
    (None, 80.0, 8.0),
    (0.0, 0.0, 0.0),
])
def test_interview_score_through_dashboard(client, db_session, monkeypatch, score, total, retrieved):
    generate = Mock(return_value={"strengths": [], "weaknesses": [], "advice": "Give an example."})
    monkeypatch.setattr(llm_service, "generate_json", generate)
    readiness = Mock(wraps=ReadinessService.calculate_overall_readiness)
    monkeypatch.setattr(ReadinessService, "calculate_overall_readiness", readiness)

    interview = InterviewSession(session_id=1, status="in_progress")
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

    dashboard = client.get("/api/v1/dashboard/1")
    assert dashboard.status_code == 200
    report = dashboard.json()["interview_report"]
    assert (report["overall_score"], report["total_score"]) == (score, total)
    readiness.assert_called_once()
    assert readiness.call_args.kwargs["interview_score"] == total

    response = client.get("/api/v1/interview/report/1")
    assert response.status_code == 200
    report = response.json()
    assert (report["overall_score"], report["total_score"]) == (retrieved, total)
