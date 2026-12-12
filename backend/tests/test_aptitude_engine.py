"""
Aptitude Test Engine & JD Selection Test Suite — Member 2
=========================================================
Tests:
1. JD keyword and skill extraction to aptitude category weighting
2. Deterministic question selection with target role prioritization
3. Test session creation and server deadline calculation
4. Active test session resume/refresh synchronization
5. Question sanitization (no correct_answer leak in student payloads)
6. Incremental answer saving
7. Server-side deadline enforcement & evaluation
8. Dashboard result integration (AptitudeResult creation)
"""

import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import SessionLocal, Base, engine
from app.models.aptitude_question import AptitudeQuestion
from app.models.aptitude_test_session import AptitudeTestSession
from app.models.aptitude_result import AptitudeResult
from app.models.profile import CandidateProfile
from app.models.session import Session as CandidateSession
from app.seed_questions import seed_questions
from app.services.aptitude_selector import extract_jd_category_weights, select_questions_for_jd

client = TestClient(app)


def _login_as_owner_of(session_id: int):
    """Auth setup: send a token for whoever owns candidate session `session_id` (creating user/session if missing)."""
    from app.core.security import create_access_token
    from app.models.user import User
    with SessionLocal() as db:
        session = db.query(CandidateSession).filter(CandidateSession.id == session_id).first()
        if not session:
            user = db.query(User).filter(User.email == f"engine-test-{session_id}@test.local").first()
            if not user:
                user = User(email=f"engine-test-{session_id}@test.local", hashed_password="x")
                db.add(user)
                db.commit()
                db.refresh(user)
            session = CandidateSession(id=session_id, user_id=user.id, session_token=f"test-session-{session_id}")
            db.add(session)
            db.commit()
        elif not db.get(User, session.user_id):
            db.add(User(id=session.user_id, email=f"engine-test-{session_id}@test.local", hashed_password="x"))
            db.commit()
        client.headers["Authorization"] = f"Bearer {create_access_token(session.user_id)}"


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if db.query(AptitudeQuestion).count() == 0:
            seed_questions(db)
        
        # Ensure candidate session 1 and profile exist
        session = db.query(CandidateSession).filter(CandidateSession.id == 1).first()
        if not session:
            session = CandidateSession(id=1, user_id=1, session_token="test-session-1")
            db.add(session)
            db.commit()

        profile = db.query(CandidateProfile).filter(CandidateProfile.session_id == 1).first()
        if not profile:
            profile = CandidateProfile(
                session_id=1,
                user_id=1,
                target_role="Full Stack Developer",
                job_description="Seeking a Full Stack Developer skilled in React, JavaScript, Node.js, SQL databases, and APIs.",
            )
            db.add(profile)
            db.commit()
    _login_as_owner_of(1)
    yield


# --- SELECTOR & WEIGHTING TESTS ---

def test_category_weight_normalization():
    jd = "Build scalable web applications using React, JavaScript, Node.js, and SQL."
    for count in [5, 10, 15, 20]:
        quotas = extract_jd_category_weights(jd, target_role="Full Stack Developer", total_questions=count)
        assert sum(quotas.values()) == count
        assert quotas["Quantitative"] >= 1
        assert quotas["Logical Reasoning"] >= 1


def test_empty_jd_fallback():
    quotas = extract_jd_category_weights("", target_role="", total_questions=10)
    assert sum(quotas.values()) == 10
    assert quotas["Quantitative"] >= 1
    assert quotas["Logical Reasoning"] >= 1
    assert quotas["Verbal Ability"] >= 1


def test_select_questions_for_jd_count_and_roles():
    with SessionLocal() as db:
        jd = "React, JavaScript, SQL, System Design"
        questions = select_questions_for_jd(
            db=db,
            target_role="Full Stack Developer",
            job_description=jd,
            num_questions=8,
            difficulty="All"
        )
        assert len(questions) == 8
        # Ensure questions are unique
        q_ids = [q.id for q in questions]
        assert len(set(q_ids)) == 8


# --- TEST ENGINE API TESTS ---

def test_start_test_session_api():
    payload = {
        "session_id": 1,
        "num_questions": 5,
        "difficulty": "All",
        "duration_minutes": 10,
        "force_new": True
    }
    response = client.post("/api/v1/aptitude/test/start", json=payload)
    assert response.status_code == 200
    data = response.json()

    assert data["session_id"] == 1
    assert data["status"] == "in_progress"
    assert len(data["questions"]) == 5
    assert data["duration_seconds"] == 600
    assert data["remaining_seconds"] > 580

    # Verify no correct_answer in questions payload
    for q in data["questions"]:
        assert "correct_answer" not in q
        assert "question" in q
        assert len(q["options"]) >= 2


def test_resume_active_test_session_api():
    # Calling start without force_new should resume existing active session
    payload = {
        "session_id": 1,
        "num_questions": 5,
        "difficulty": "All",
        "duration_minutes": 10,
        "force_new": False
    }
    res1 = client.post("/api/v1/aptitude/test/start", json=payload)
    data1 = res1.json()

    res2 = client.post("/api/v1/aptitude/test/start", json=payload)
    data2 = res2.json()

    # Same test_session_id returned
    assert data1["test_session_id"] == data2["test_session_id"]


def test_get_test_session_api():
    # Start a test session
    payload = {
        "session_id": 1,
        "num_questions": 5,
        "duration_minutes": 10,
        "force_new": True
    }
    start_res = client.post("/api/v1/aptitude/test/start", json=payload)
    test_id = start_res.json()["test_session_id"]

    get_res = client.get(f"/api/v1/aptitude/test/{test_id}")
    assert get_res.status_code == 200
    data = get_res.json()
    assert data["test_session_id"] == test_id
    assert data["status"] == "in_progress"


def test_save_answer_api():
    payload = {
        "session_id": 1,
        "num_questions": 5,
        "duration_minutes": 10,
        "force_new": True
    }
    start_res = client.post("/api/v1/aptitude/test/start", json=payload)
    data = start_res.json()
    test_id = data["test_session_id"]
    q1 = data["questions"][0]

    # Save answer for question 1
    save_res = client.post(
        f"/api/v1/aptitude/test/{test_id}/save-answer",
        json={"question_id": str(q1["id"]), "selected_option": q1["options"][0]}
    )
    assert save_res.status_code == 200
    assert save_res.json()["status"] == "saved"
    assert save_res.json()["user_answers"][str(q1["id"])] == q1["options"][0]


def test_submit_test_session_api():
    payload = {
        "session_id": 1,
        "num_questions": 5,
        "duration_minutes": 10,
        "force_new": True
    }
    start_res = client.post("/api/v1/aptitude/test/start", json=payload)
    data = start_res.json()
    test_id = data["test_session_id"]
    questions = data["questions"]

    # Fetch actual correct answers from DB to submit perfect score
    answers = {}
    with SessionLocal() as db:
        for q in questions:
            db_q = db.query(AptitudeQuestion).filter(AptitudeQuestion.id == q["id"]).first()
            if db_q:
                answers[str(q["id"])] = db_q.correct_answer

    submit_res = client.post(
        f"/api/v1/aptitude/test/{test_id}/submit",
        json={"answers": answers}
    )
    assert submit_res.status_code == 200
    result = submit_res.json()

    assert result["test_session_id"] == test_id
    assert result["status"] == "completed"
    assert result["correct_count"] == 5
    assert result["percentage"] == 100.0
    assert "section_scores" in result
    assert len(result["question_review"]) == 5

    # Verify review includes correct answers and explanations
    for rev in result["question_review"]:
        assert rev["is_correct"] is True
        assert rev["correct_answer"] is not None

    # Verify AptitudeResult was created for session 1
    with SessionLocal() as db:
        apt_res = db.query(AptitudeResult).filter(AptitudeResult.session_id == 1).order_by(AptitudeResult.completed_at.desc()).first()
        assert apt_res is not None
        assert apt_res.total_score == 100.0


def test_server_deadline_enforcement_expired():
    # Create test session with deadline set in the past
    with SessionLocal() as db:
        past_time = datetime.utcnow() - timedelta(minutes=15)
        expired_test = AptitudeTestSession(
            session_id=1,
            target_role="Full Stack Developer",
            difficulty="All",
            question_ids=[1, 2],
            user_answers={},
            start_time=past_time,
            duration_seconds=300,
            deadline=past_time + timedelta(seconds=300),  # expired 10 minutes ago
            status="in_progress",
            created_at=past_time,
        )
        db.add(expired_test)
        db.commit()
        db.refresh(expired_test)
        expired_id = expired_test.id

    submit_res = client.post(
        f"/api/v1/aptitude/test/{expired_id}/submit",
        json={"answers": {"1": "wrong"}}
    )
    assert submit_res.status_code == 200
    data = submit_res.json()
    assert data["status"] == "expired"


def test_report_all_questions_answered():
    """Verify that when all questions are answered, report and answers_summary contain selected_option and user_answer."""
    _login_as_owner_of(10)
    payload = {
        "session_id": 10,
        "num_questions": 4,
        "duration_minutes": 10,
        "force_new": True
    }
    start_res = client.post("/api/v1/aptitude/test/start", json=payload)
    assert start_res.status_code == 200
    data = start_res.json()
    test_id = data["test_session_id"]
    questions = data["questions"]
    assert len(questions) == 4

    # Submit an answer for EVERY question
    answers = {}
    with SessionLocal() as db:
        for q in questions:
            db_q = db.query(AptitudeQuestion).filter(AptitudeQuestion.id == q["id"]).first()
            answers[str(q["id"])] = db_q.correct_answer

    submit_res = client.post(f"/api/v1/aptitude/test/{test_id}/submit", json={"answers": answers})
    assert submit_res.status_code == 200

    # Query report
    report_res = client.get("/api/v1/aptitude/report/10")
    assert report_res.status_code == 200
    report = report_res.json()

    assert report["total_questions"] == 4
    assert report["attempted_questions"] == 4
    assert report["unattempted_questions"] == 0
    assert report["answers_summary"] is not None
    assert len(report["answers_summary"]) == 4

    for item in report["answers_summary"]:
        expected_ans = answers[str(item["id"])]
        assert item["selected_option"] == expected_ans
        assert item["user_answer"] == expected_ans
        assert item["selected_option"] is not None
        assert item["user_answer"] is not None
        assert item["status"] == "correct"


def test_report_with_skipped_questions():
    """Verify that when some questions are skipped, report correctly preserves answers and distinguishes skipped ones."""
    _login_as_owner_of(11)
    payload = {
        "session_id": 11,
        "num_questions": 4,
        "duration_minutes": 10,
        "force_new": True
    }
    start_res = client.post("/api/v1/aptitude/test/start", json=payload)
    assert start_res.status_code == 200
    data = start_res.json()
    test_id = data["test_session_id"]
    questions = data["questions"]
    assert len(questions) == 4

    # Answer only the first 2 questions, skip the last 2 questions
    answers = {}
    with SessionLocal() as db:
        for q in questions[:2]:
            db_q = db.query(AptitudeQuestion).filter(AptitudeQuestion.id == q["id"]).first()
            answers[str(q["id"])] = db_q.correct_answer

    submit_res = client.post(f"/api/v1/aptitude/test/{test_id}/submit", json={"answers": answers})
    assert submit_res.status_code == 200

    # Query report
    report_res = client.get("/api/v1/aptitude/report/11")
    assert report_res.status_code == 200
    report = report_res.json()

    assert report["total_questions"] == 4
    assert report["attempted_questions"] == 2
    assert report["unattempted_questions"] == 2
    assert report["answers_summary"] is not None
    assert len(report["answers_summary"]) == 4

    answered_ids = {q["id"] for q in questions[:2]}
    skipped_ids = {q["id"] for q in questions[2:]}

    for item in report["answers_summary"]:
        if item["id"] in answered_ids:
            expected_ans = answers[str(item["id"])]
            assert item["selected_option"] == expected_ans
            assert item["user_answer"] == expected_ans
            assert item["is_correct"] is True
            assert item["status"] == "correct"
        elif item["id"] in skipped_ids:
            assert item["selected_option"] is None
            assert item["user_answer"] is None
            assert item["is_correct"] is False
            assert item["status"] == "unattempted"
