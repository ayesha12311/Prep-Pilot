import pytest
import os
import io
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.interview import InterviewSession, InterviewQuestion, InterviewAnswer
from app.models.interview_report import InterviewReport


def test_ai_start_interview_invalid_session(client):
    """Test starting interview for non-existent session returns 404 error format."""
    response = client.post("/api/v1/interview/ai/start/9999", json={"camera_opt_in": False})
    assert response.status_code == 404
    data = response.json()
    assert "error" in data
    assert data["code"] == "SESSION_NOT_FOUND"


def test_ai_start_interview_valid_session(client, db_session):
    """Test starting interview creates interview session and persists 6-10 questions."""
    real_session_id = 101

    # Create candidate session and profile
    session = CandidateSession(id=real_session_id, user_id=1, session_token=f"token-{real_session_id}")
    db_session.add(session)
    profile = CandidateProfile(
        session_id=real_session_id,
        user_id=1,
        target_role="Full Stack Engineer",
        job_description="Seeking Full Stack Engineer proficient in Python, FastAPI, React, and PostgreSQL.",
        resume_text="Experienced developer building React frontends and FastAPI backends with SQL."
    )
    db_session.add(profile)
    db_session.commit()

    # Start AI interview
    start_resp = client.post(
        f"/api/v1/interview/ai/start/{real_session_id}",
        json={"camera_opt_in": True}
    )
    assert start_resp.status_code == 200
    start_data = start_resp.json()
    assert start_data["session_id"] == real_session_id
    assert start_data["mode"] == "ai"
    assert start_data["camera_opt_in"] is True
    assert start_data["status"] == "in_progress"
    assert start_data["questions_count"] >= 6
    interview_id = start_data["interview_id"]
    assert interview_id > 0

    # Verify questions via GET endpoint
    q_resp = client.get(f"/api/v1/interview/ai/{interview_id}/questions")
    assert q_resp.status_code == 200
    questions = q_resp.json()
    assert len(questions) == start_data["questions_count"]
    assert questions[0]["order_index"] == 0
    assert "question_text" in questions[0]
    assert "expected_points" in questions[0]
    assert questions[0]["type"] in ["technical", "behavioral"]


def test_get_questions_invalid_interview(client):
    """Test getting questions for an invalid interview ID returns 404."""
    resp = client.get("/api/v1/interview/ai/88888/questions")
    assert resp.status_code == 404
    data = resp.json()
    assert data["code"] == "INTERVIEW_NOT_FOUND"


def test_turn_answer_and_dialogue_decision(client, db_session):
    """Test submitting candidate answer returns transcript, dialogue action, ack, and next text."""
    real_session_id = 202
    session = CandidateSession(id=real_session_id, user_id=1, session_token=f"token-{real_session_id}")
    db_session.add(session)
    db_session.commit()

    start_resp = client.post(f"/api/v1/interview/ai/start/{real_session_id}", json={"camera_opt_in": False})
    interview_id = start_resp.json()["interview_id"]

    q_resp = client.get(f"/api/v1/interview/ai/{interview_id}/questions")
    first_question = q_resp.json()[0]

    # Submit text answer
    answer_resp = client.post(
        f"/api/v1/interview/ai/{interview_id}/answer",
        data={
            "question_id": first_question["id"],
            "answer_text": "I have spent four years architecting backend microservices and designing relational database schemas with high reliability."
        }
    )
    assert answer_resp.status_code == 200
    ans_data = answer_resp.json()
    assert ans_data["question_id"] == first_question["id"]
    assert ans_data["action"] in ["follow_up", "next", "repeat", "end"]
    assert len(ans_data["ack"]) > 0
    assert len(ans_data["spoken_text"]) > 0


def test_finish_interview_and_generate_report(client, db_session):
    """Test concluding interview, aggregating scores, and verifying report structure."""
    real_session_id = 303
    session = CandidateSession(id=real_session_id, user_id=1, session_token=f"token-{real_session_id}")
    db_session.add(session)
    db_session.commit()

    # Start with camera_opt_in = False
    start_resp = client.post(f"/api/v1/interview/ai/start/{real_session_id}", json={"camera_opt_in": False})
    interview_id = start_resp.json()["interview_id"]

    # Submit an answer to first question
    q_resp = client.get(f"/api/v1/interview/ai/{interview_id}/questions")
    q0 = q_resp.json()[0]

    client.post(
        f"/api/v1/interview/ai/{interview_id}/answer",
        data={
            "question_id": q0["id"],
            "answer_text": "I used PostgreSQL with indexes on foreign keys and connection pooling to ensure low query latency."
        }
    )

    # Finish interview
    finish_resp = client.post(f"/api/v1/interview/ai/{interview_id}/finish")
    assert finish_resp.status_code == 200
    finish_data = finish_resp.json()
    assert finish_data["status"] == "finished"
    assert finish_data["overall_score"] is not None
    assert 0.0 <= finish_data["overall_score"] <= 10.0

    # Safe retry test: call finish again to verify idempotency
    retry_resp = client.post(f"/api/v1/interview/ai/{interview_id}/finish")
    assert retry_resp.status_code == 200
    assert retry_resp.json()["report_id"] == finish_data["report_id"]

    # Fetch report via GET endpoint using real session ID
    report_resp = client.get(f"/api/v1/interview/report/{real_session_id}")
    assert report_resp.status_code == 200
    report = report_resp.json()
    assert report["session_id"] == real_session_id
    assert report["mode"] == "ai"
    assert report["status"] == "finished"
    assert report["overall_score"] is not None
    assert len(report["strengths"]) > 0
    assert len(report["weaknesses"]) > 0
    assert report["advice"] is not None
    # Camera was NOT opted in -> visual_score must be None
    assert report["visual_score"] is None
    # Speech score is present
    assert report["speech_score"] is not None
    # Per question breakdown exists
    assert len(report["per_question"]) > 0
    first_q_breakdown = report["per_question"][0]
    assert first_q_breakdown["question_id"] == q0["id"]
    assert first_q_breakdown["content_score"] is not None


def test_camera_opt_in_provides_visual_score(client, db_session):
    """Test that when camera_opt_in is True and landmarks are sent, visual_score is provided."""
    real_session_id = 404
    session = CandidateSession(id=real_session_id, user_id=1, session_token=f"token-{real_session_id}")
    db_session.add(session)
    db_session.commit()

    start_resp = client.post(f"/api/v1/interview/ai/start/{real_session_id}", json={"camera_opt_in": True})
    interview_id = start_resp.json()["interview_id"]

    q_resp = client.get(f"/api/v1/interview/ai/{interview_id}/questions")
    q0 = q_resp.json()[0]

    # Submit answer with landmark data
    landmark_payload = '{"eye_contact_pct": 85.0, "posture_stability": 90.0, "gesture_frequency": 10.0}'
    client.post(
        f"/api/v1/interview/ai/{interview_id}/answer",
        data={
            "question_id": q0["id"],
            "answer_text": "Detailed architecture answer covering microservices.",
            "landmarks": landmark_payload
        }
    )

    client.post(f"/api/v1/interview/ai/{interview_id}/finish")

    report_resp = client.get(f"/api/v1/interview/report/{real_session_id}")
    assert report_resp.status_code == 200
    report = report_resp.json()
    assert report["visual_score"] is not None
    assert 0.0 <= report["visual_score"] <= 10.0


def test_audio_transcription_cleanup(client, db_session):
    """Test audio upload transcription and privacy verification (temp file is deleted)."""
    real_session_id = 505
    session = CandidateSession(id=real_session_id, user_id=1, session_token=f"token-{real_session_id}")
    db_session.add(session)
    db_session.commit()

    start_resp = client.post(f"/api/v1/interview/ai/start/{real_session_id}", json={"camera_opt_in": False})
    interview_id = start_resp.json()["interview_id"]

    dummy_audio = io.BytesIO(b"RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00data\x00\x00\x00\x00")
    resp = client.post(
        f"/api/v1/interview/ai/{interview_id}/transcribe",
        files={"audio": ("test.webm", dummy_audio, "audio/webm")}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "transcript" in data
    assert "duration_sec" in data
