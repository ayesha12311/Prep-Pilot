import json
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event

from app.api.v1 import interview as interview_routes
from app.models.interview import InterviewAnswer, InterviewQuestion, InterviewSession
from app.models.profile import CandidateProfile
from app.services import interview_orchestrator, llm_service


BASE = "/api/v1/interview/ai"


@pytest.fixture
def active_attempt(client, db_session, profile):
    interview_id = client.post(f"{BASE}/start/1").json()["interview_id"]
    question = db_session.get(InterviewSession, interview_id).questions[0]
    return f"{BASE}/{interview_id}", question.id


@pytest.mark.parametrize("endpoint", ["transcribe", "answer"])
@pytest.mark.parametrize("failure", ["write", "transcription", "delete"])
def test_audio_failure_cleanup(client, active_attempt, monkeypatch, caplog, tmp_path, endpoint, failure):
    base, question_id = active_attempt
    paths = []
    original = interview_routes.tempfile.NamedTemporaryFile

    def create_file(**kwargs):
        temp = original(dir=tmp_path, **kwargs)
        paths.append(Path(temp.name))
        if failure == "write":
            write = temp.write

            def partial_write(content):
                write(content[:3])
                raise OSError("write failed")

            temp.write = partial_write
        return temp

    target_mod = interview_routes if endpoint == "transcribe" else interview_orchestrator
    monkeypatch.setattr(target_mod, "tempfile", Mock(NamedTemporaryFile=create_file))
    if failure == "delete":
        remove = Mock(side_effect=PermissionError("private-name recording"))
        monkeypatch.setattr(target_mod, "os", Mock(remove=remove))

    error = interview_routes.STTError("Cannot decode audio.", "AUDIO_TRANSCRIPTION_FAILED")
    decoder = Mock(side_effect=error)
    monkeypatch.setattr(interview_routes, "transcribe_audio_file" if endpoint == "transcribe" else "transcribe", decoder)

    def submit():
        return client.post(f"{base}/{endpoint}", data={"question_id": question_id},
                           files={"audio": ("private-name.webm", b"recording", "audio/webm")})

    response = submit()
    assert response.status_code == (500 if failure == "write" else 422)
    assert response.json()["code"] == ("TRANSCRIPTION_FAILED" if failure == "write" else error.code)

    assert len(paths) == 1
    assert decoder.call_count == (0 if failure == "write" else 1)
    if failure == "delete":
        remove.assert_called_once_with(str(paths[0]))
        paths[0].unlink()
        warnings = [r for r in caplog.records if r.name == target_mod.logger.name and r.levelname == "WARNING"]
        assert len(warnings) == 1 and "delete" in warnings[0].message
        assert not warnings[0].exc_info
        for private in ("private-name", "recording", str(paths[0])):
            assert private not in caplog.text
    assert not paths[0].exists()


@pytest.mark.parametrize("answered", [False, True])
def test_finished_attempt_blocks_questions_and_answers(client, db_session, active_attempt, answered):
    base, question_id = active_attempt
    data = {"question_id": question_id, "answer_text": "Check logs"}
    if answered:
        assert client.post(f"{base}/answer", data=data).status_code == 200
    finished = client.post(f"{base}/finish")
    assert finished.status_code == 200
    report = client.get("/api/v1/interview/report/1").json()
    assert report["status"] == "finished"
    for response in (
        client.get(f"{base}/questions"),
        client.post(f"{base}/answer", data=data),
        client.post(f"{base}/answer", data={**data, "is_follow_up": True}),
    ):
        assert response.status_code == 409
        assert response.json()["code"] == "INTERVIEW_FINISHED"
    assert db_session.query(InterviewAnswer).filter_by(question_id=question_id).count() == int(answered)
    assert client.get("/api/v1/interview/report/1").json() == report
    client.use_session(2)
    assert client.get(f"{base}/questions").status_code == 404
    assert client.post(f"{base}/answer", data=data).status_code == 404


def test_active_attempt_accepts_main_and_follow_up(client, db_session, active_attempt):
    base, question_id = active_attempt
    questions = client.get(f"{base}/questions")
    assert questions.status_code == 200 and questions.json()
    data = {"question_id": question_id, "answer_text": "Check logs"}
    assert client.post(f"{base}/answer", data=data).status_code == 200
    assert client.post(f"{base}/answer", data={**data, "is_follow_up": True}).status_code == 200
    main, follow_up = db_session.query(InterviewAnswer).filter_by(question_id=question_id).order_by(InterviewAnswer.id)
    assert follow_up.is_follow_up and follow_up.parent_answer_id == main.id


@pytest.fixture(autouse=True)
def mock_llm(monkeypatch):
    monkeypatch.setattr(llm_service.settings, "LLM_PROVIDER", "gemini")
    questions = [
        {
            "question_text": f"How would you debug pipeline failure {index}?",
            "based_on": "Job description: data pipelines",
            "type": "technical" if index % 2 == 0 else "behavioral",
            "intent": "Assess troubleshooting skills",
            "expected_points": ["Check pipeline logs"],
            "order_index": index,
        }
        for index in range(6)
    ]
    monkeypatch.setattr(llm_service, "generate_json", Mock(return_value=questions))


@pytest.fixture
def profile(client, db_session):
    owner = client.use_session(1)
    profile = CandidateProfile(
        session_id=1,
        user_id=owner.id,
        target_role="Data Engineer",
        job_description="Build and maintain data pipelines.",
        resume_text="Built a streaming pipeline.",
    )
    db_session.add(profile)
    db_session.commit()
    return profile


@pytest.mark.parametrize("content, comm", [(None, None), (None, 9.0), (6.4, 9.0)])
def test_answer_scores_survive_reporting(client, db_session, profile, monkeypatch, content, comm):
    interview_id = client.post(f"{BASE}/start/1").json()["interview_id"]
    question = db_session.get(InterviewSession, interview_id).questions[0]
    monkeypatch.setattr(
        interview_routes,
        "decide_next",
        Mock(return_value={
            "action": "next",
            "probe_type": None,
            "ack": "Okay.",
            "spoken_text": "Let's move on.",
        }),
    )
    llm_service.generate_json.side_effect = [
        llm_service.LLMError("offline") if content is None else {"score": content, "reasoning": "Partial"},
        {} if comm is None else {"score": comm, "notes": "Clear"},
    ]
    response = client.post(f"{BASE}/{interview_id}/answer", data={
        "question_id": question.id, "answer_text": "Check logs",
    })
    assert response.status_code == 200
    expected = (content, comm)
    db_session.expire_all()
    answer = db_session.query(InterviewAnswer).filter_by(interview_id=interview_id).one()
    assert (answer.content_score, answer.comm_score) == expected
    assert answer.speech_json is None
    assert client.post(f"{BASE}/{interview_id}/finish").status_code == 200
    report = client.get("/api/v1/interview/report/1").json()
    detail = next(q for q in report["per_question"] if q["question_id"] == question.id)
    assert (detail["content_score"], detail["comm_score"]) == expected


@pytest.mark.parametrize("provided", ["Check logs", ""])
def test_answer_audio_lifetime(client, db_session, profile, monkeypatch, provided):
    interview_id = client.post(f"{BASE}/start/1").json()["interview_id"]
    question = db_session.get(InterviewSession, interview_id).questions[0]
    transcribe = Mock(return_value={"transcript": "Read logs"})
    monkeypatch.setattr(interview_routes, "transcribe", transcribe)
    monkeypatch.setattr(interview_routes, "evaluate_content", Mock(return_value={}))
    monkeypatch.setattr(interview_routes, "evaluate_communication", Mock(return_value={}))
    paths = []
    metrics = {"score": 3.1, "wpm": 120, "filler_count": 0, "pitch_variation": 25}

    def evaluate(path, transcript):
        paths.append(Path(path))
        assert paths[-1].read_bytes() == b"recording"
        assert transcript == (provided or "Read logs")
        return metrics

    monkeypatch.setattr(interview_routes, "evaluate_speech", evaluate)
    response = client.post(
        f"{BASE}/{interview_id}/answer",
        data={"question_id": question.id, "answer_text": provided},
        files={"audio": ("answer.webm", b"recording", "audio/webm")},
    )
    assert response.status_code == 200
    assert transcribe.call_count == (0 if provided else 1)
    assert len(paths) == 1 and not paths[0].exists()
    answer = db_session.query(InterviewAnswer).filter_by(interview_id=interview_id).one()
    assert answer.speech_json == metrics


def test_start_saves_interview_and_questions_together(client, db_session, profile, monkeypatch):
    generate = interview_routes.generate_questions
    generation_calls = []
    commits = []

    def generate_before_saving(**kwargs):
        generation_calls.append((db_session.query(InterviewSession).count(), kwargs))
        return generate(**kwargs)

    monkeypatch.setattr(interview_routes, "generate_questions", generate_before_saving)
    event.listen(db_session, "after_commit", lambda session: commits.append(True))
    response = client.post(f"{BASE}/start/1", json={"camera_opt_in": True})

    assert response.status_code == 200
    body = response.json()
    assert body["session_id"] == 1
    assert body["mode"] == "ai"
    assert body["status"] == "in_progress"
    assert body["camera_opt_in"] is True
    interview = db_session.get(InterviewSession, body["interview_id"])
    assert 6 <= body["questions_count"] == len(interview.questions) <= 10
    assert generation_calls == [(0, {
        "resume_json": {"resume_text": profile.resume_text},
        "job_description": profile.job_description,
        "role": profile.target_role,
    })]
    assert len(commits) == 1


def test_repeated_start_reuses_questions(client, db_session, profile, monkeypatch):
    first = client.post(f"{BASE}/start/1").json()
    url = f"{BASE}/{first['interview_id']}/questions"
    original_questions = client.get(url).json()

    def unexpected_generation(**kwargs):
        pytest.fail("Questions were regenerated for an active interview")

    monkeypatch.setattr(interview_routes, "generate_questions", unexpected_generation)
    response = client.post(f"{BASE}/start/1", json={"camera_opt_in": True})
    assert response.status_code == 200
    assert response.json()["interview_id"] == first["interview_id"]
    assert response.json()["questions_count"] == len(original_questions)
    assert response.json()["camera_opt_in"] is True
    assert db_session.query(InterviewSession).count() == 1
    assert client.get(url).json() == original_questions


def test_get_returns_questions_in_order(client, db_session):
    interview = InterviewSession(session_id=1, mode="ai")
    interview.questions = [
        InterviewQuestion(question_text=f"Question {index}", order_index=index)
        for index in (2, 0, 1)
    ]
    db_session.add(interview)
    db_session.commit()

    response = client.get(f"{BASE}/{interview.id}/questions")
    assert response.status_code == 200
    assert [(q["order_index"], q["question_text"]) for q in response.json()] == [
        (0, "Question 0"), (1, "Question 1"), (2, "Question 2"),
    ]


@pytest.mark.parametrize(("method", "path"), [("POST", "/start/1"), ("GET", "/1/questions")])
def test_requires_token(client, method, path):
    del client.headers["Authorization"]
    response = client.request(method, BASE + path)
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_another_users_session_and_interview_return_404(client, db_session):
    client.use_session(2)
    interview = InterviewSession(session_id=2, mode="ai")
    db_session.add(interview)
    db_session.commit()
    client.use_session(1)

    start = client.post(f"{BASE}/start/2")
    questions = client.get(f"{BASE}/{interview.id}/questions")
    assert start.status_code == questions.status_code == 404
    assert start.json()["code"] == "SESSION_NOT_FOUND"
    assert questions.json()["code"] == "INTERVIEW_NOT_FOUND"


def test_start_requires_profile(client, db_session):
    response = client.post(f"{BASE}/start/1")
    assert response.status_code == 400
    assert "profile" in response.json()["error"].lower()
    assert db_session.query(InterviewSession).count() == 0


@pytest.mark.parametrize("job_description", ["", " \t\n "])
def test_start_requires_job_description(client, db_session, profile, job_description):
    profile.job_description = job_description
    db_session.commit()

    response = client.post(f"{BASE}/start/1")
    assert response.status_code == 400
    assert "job description" in response.json()["error"].lower()
    assert db_session.query(InterviewSession).count() == 0


@pytest.mark.parametrize("raises", [True, False], ids=["exception", "empty-result"])
def test_generation_failure_saves_nothing(client, db_session, profile, monkeypatch, raises):
    def fail_generation(**kwargs):
        if raises:
            raise RuntimeError("Generator unavailable")
        return []

    monkeypatch.setattr(interview_routes, "generate_questions", fail_generation)
    with TestClient(client.app, raise_server_exceptions=False, headers=client.headers) as error_client:
        response = error_client.post(f"{BASE}/start/1")

    assert (
        response.status_code,
        db_session.query(InterviewSession).count(),
        db_session.query(InterviewQuestion).count(),
    ) == (503, 0, 0)
    assert response.json()["code"] == "QUESTION_GENERATION_FAILED"


def test_start_recovers_active_interview_without_questions(client, db_session, profile):
    interview = InterviewSession(session_id=1, mode="ai", status="in_progress")
    db_session.add(interview)
    db_session.commit()

    response = client.post(f"{BASE}/start/1")
    assert response.status_code == 200
    assert response.json()["interview_id"] == interview.id
    assert response.json()["questions_count"] == len(interview.questions) > 0
    assert db_session.query(InterviewSession).count() == 1


def test_ai_routes_ignore_human_interviews(client, db_session, profile):
    human = InterviewSession(session_id=1, mode="human", status="in_progress")
    human.questions = [InterviewQuestion(question_text="Human interview question")]
    db_session.add(human)
    db_session.commit()

    start = client.post(f"{BASE}/start/1", json={"camera_opt_in": True})
    questions = client.get(f"{BASE}/{human.id}/questions")
    assert (start.status_code, start.json()["interview_id"] != human.id, questions.status_code) == (
        200, True, 404,
    )
    assert human.camera_opt_in is False


def _visual_payload():
    face = [{"x": 0.5, "y": 0.5, "z": 0.0} for _ in range(478)]
    face[33]["x"], face[263]["x"] = 0.25, 0.75
    return json.dumps({
        "landmarks": face,
        "metrics": {
            "faceDetected": True,
            "landmarkCount": 478,
            "eyeContactPct": 100,
            "headStability": 96,
            "postureStability": 80,
            "gestureFrequency": 4.5,
            "timestampMs": 1234,
        },
    })


@pytest.mark.parametrize(("opted_in", "landmarks", "expected"), [
    (True, _visual_payload(), {
        "score": 9.4,
        "eye_contact_pct": 100.0,
        "posture_stability": 80.0,
        "gesture_frequency": 4.5,
    }),
    (True, None, None),
    (True, "not json", None),
    (True, "[1, 2]", None),
    (False, _visual_payload(), None),
    (True, json.dumps({"metrics": {"faceDetected": False, "eyeContactPct": 0}}), {
        "score": 0.0,
        "eye_contact_pct": 0.0,
        "posture_stability": None,
        "gesture_frequency": None,
    }),
    (True, json.dumps({"metrics": {
        "faceDetected": False, "eyeContactPct": None, "detectorFailed": True,
    }}), None),
], ids=["persisted", "camera-off", "malformed", "not-an-object", "not-opted-in",
        "no-face", "detector-failed"])
def test_answer_persists_visual_json(client, db_session, opted_in, landmarks, expected):
    interview = InterviewSession(session_id=1, mode="ai", camera_opt_in=opted_in)
    interview.questions = [InterviewQuestion(question_text="Why this role?", order_index=0)]
    db_session.add(interview)
    db_session.commit()

    data = {"question_id": str(interview.questions[0].id), "answer_text": "I enjoy debugging."}
    if landmarks is not None:
        data["landmarks"] = landmarks
    response = client.post(f"{BASE}/{interview.id}/answer", data=data)

    assert response.status_code == 200
    db_session.expire_all()
    answer = db_session.query(InterviewAnswer).filter_by(interview_id=interview.id).one()
    assert answer.visual_json == expected


def test_start_and_timing_endpoint_use_persisted_started_at(client, db_session, profile):
    start = client.post(f"{BASE}/start/1")
    assert start.status_code == 200
    start_body = start.json()
    interview_id = start_body["interview_id"]
    assert start_body["time_budget_seconds"] == 1800
    assert start_body["started_at"] is not None
    assert 1790 <= start_body["remaining_time_seconds"] <= 1800

    # Backdate started_at by 10 minutes: neither /timing nor resuming /start resets it.
    interview = db_session.get(InterviewSession, interview_id)
    original_started_at = datetime.utcnow() - timedelta(minutes=10)
    interview.started_at = original_started_at
    db_session.commit()

    timing = client.get(f"{BASE}/{interview_id}/timing")
    assert timing.status_code == 200
    timing_body = timing.json()
    assert timing_body["interview_id"] == interview_id
    assert timing_body["status"] == "in_progress"
    assert timing_body["time_budget_seconds"] == 1800
    assert 595 <= timing_body["elapsed_seconds"] <= 610
    assert 1190 <= timing_body["remaining_time_seconds"] <= 1205
    assert timing_body["is_expired"] is False

    resumed = client.post(f"{BASE}/start/1")
    assert resumed.status_code == 200
    assert resumed.json()["interview_id"] == interview_id
    assert 1190 <= resumed.json()["remaining_time_seconds"] <= 1205
    db_session.expire_all()
    assert db_session.get(InterviewSession, interview_id).started_at == original_started_at

    # Ownership check: another session cannot inspect this interview's timing.
    client.use_session(2)
    assert client.get(f"{BASE}/{interview_id}/timing").status_code == 404


def test_timing_endpoint_reports_expired_and_finished_states(client, db_session, profile):
    interview_id = client.post(f"{BASE}/start/1").json()["interview_id"]
    interview = db_session.get(InterviewSession, interview_id)
    interview.started_at = datetime.utcnow() - timedelta(minutes=31)
    db_session.commit()

    expired = client.get(f"{BASE}/{interview_id}/timing")
    assert expired.status_code == 200
    assert expired.json()["remaining_time_seconds"] == 0.0
    assert expired.json()["is_expired"] is True

    # Finishing also locks remaining_time_seconds at 0.0 and is_expired=True.
    interview.started_at = datetime.utcnow() - timedelta(minutes=2)
    interview.status = "finished"
    db_session.commit()

    finished = client.get(f"{BASE}/{interview_id}/timing")
    assert finished.status_code == 200
    assert finished.json()["status"] == "finished"
    assert finished.json()["remaining_time_seconds"] == 0.0
    assert finished.json()["is_expired"] is True


def test_start_closes_expired_in_progress_interview_and_creates_new_one(client, db_session, profile):
    first = client.post(f"{BASE}/start/1")
    assert first.status_code == 200
    old_id = first.json()["interview_id"]

    old_interview = db_session.get(InterviewSession, old_id)
    old_interview.started_at = datetime.utcnow() - timedelta(minutes=31)
    db_session.commit()

    second = client.post(f"{BASE}/start/1")
    assert second.status_code == 200
    second_body = second.json()
    assert second_body["interview_id"] != old_id
    assert second_body["status"] == "in_progress"
    assert second_body["remaining_time_seconds"] >= 1790
    assert "Resuming" not in second_body["message"]

    db_session.expire_all()
    closed = db_session.get(InterviewSession, old_id)
    assert closed is not None
    assert closed.status == "finished"
    assert closed.ended_at is not None
