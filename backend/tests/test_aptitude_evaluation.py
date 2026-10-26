import pytest
from app.services.aptitude_service import AptitudeEvaluationService, APTITUDE_QUESTION_BANK

def test_all_answers_correct():
    """Verify metrics when candidate answers every question correctly (100% score & accuracy)."""
    submitted = {q["id"]: q["correct_option"] for q in APTITUDE_QUESTION_BANK}
    result = AptitudeEvaluationService.evaluate_submission(submitted, time_taken_seconds=300)

    assert result["total_questions"] == len(APTITUDE_QUESTION_BANK)
    assert result["attempted_questions"] == len(APTITUDE_QUESTION_BANK)
    assert result["unattempted_questions"] == 0
    assert result["correct_answers"] == len(APTITUDE_QUESTION_BANK)
    assert result["incorrect_answers"] == 0
    assert result["accuracy"] == 100.0
    assert result["total_score"] == 100.0
    assert result["time_taken_seconds"] == 300
    assert len(result["strengths"]) > 0


def test_all_answers_incorrect():
    """Verify metrics when candidate answers every question with a wrong choice (0% score & accuracy)."""
    submitted = {}
    for q in APTITUDE_QUESTION_BANK:
        # Pick an option that is definitely not the correct one
        wrong_choice = [opt for opt in ["A", "B", "C", "D"] if opt != q["correct_option"]][0]
        submitted[q["id"]] = wrong_choice

    result = AptitudeEvaluationService.evaluate_submission(submitted, time_taken_seconds=240)

    assert result["total_questions"] == len(APTITUDE_QUESTION_BANK)
    assert result["attempted_questions"] == len(APTITUDE_QUESTION_BANK)
    assert result["unattempted_questions"] == 0
    assert result["correct_answers"] == 0
    assert result["incorrect_answers"] == len(APTITUDE_QUESTION_BANK)
    assert result["accuracy"] == 0.0
    assert result["total_score"] == 0.0
    assert result["time_taken_seconds"] == 240
    assert len(result["weaknesses"]) > 0


def test_no_questions_attempted():
    """Verify zero attempted questions safely handles division by zero (0% score & 0% accuracy)."""
    result = AptitudeEvaluationService.evaluate_submission({}, time_taken_seconds=0)

    assert result["total_questions"] == len(APTITUDE_QUESTION_BANK)
    assert result["attempted_questions"] == 0
    assert result["unattempted_questions"] == len(APTITUDE_QUESTION_BANK)
    assert result["correct_answers"] == 0
    assert result["incorrect_answers"] == 0
    assert result["accuracy"] == 0.0
    assert result["total_score"] == 0.0
    assert result["time_taken_seconds"] == 0


def test_mixed_answers_and_accuracy():
    """Verify mixed correct, incorrect, and unattempted answers calculate properly."""
    # Attempt only first 10 questions: 8 correct, 2 incorrect. Leave remaining 10 unattempted.
    submitted = {}
    for i, q in enumerate(APTITUDE_QUESTION_BANK[:10]):
        if i < 8:
            submitted[q["id"]] = q["correct_option"]
        else:
            wrong_choice = [opt for opt in ["A", "B", "C", "D"] if opt != q["correct_option"]][0]
            submitted[q["id"]] = wrong_choice

    result = AptitudeEvaluationService.evaluate_submission(submitted, time_taken_seconds=180)

    assert result["total_questions"] == 20
    assert result["attempted_questions"] == 10
    assert result["unattempted_questions"] == 10
    assert result["correct_answers"] == 8
    assert result["incorrect_answers"] == 2
    # Accuracy = 8 / 10 = 80.0%
    assert result["accuracy"] == 80.0
    # Overall score = 8 / 20 = 40.0%
    assert result["total_score"] == 40.0
    assert result["time_taken_seconds"] == 180


def test_category_wise_calculation():
    """Verify category-wise performance breakdown produces exact metrics for each category."""
    # Answer all Quantitative correctly (5/5) and none of Verbal (0/5)
    submitted = {}
    for q in APTITUDE_QUESTION_BANK:
        if q["category"] == "Quantitative Aptitude":
            submitted[q["id"]] = q["correct_option"]
        elif q["category"] == "Logical Reasoning":
            # Attempt 3: 2 correct, 1 wrong
            pass

    log_q = [q for q in APTITUDE_QUESTION_BANK if q["category"] == "Logical Reasoning"]
    submitted[log_q[0]["id"]] = log_q[0]["correct_option"]
    submitted[log_q[1]["id"]] = log_q[1]["correct_option"]
    wrong = [opt for opt in ["A", "B", "C", "D"] if opt != log_q[2]["correct_option"]][0]
    submitted[log_q[2]["id"]] = wrong

    result = AptitudeEvaluationService.evaluate_submission(submitted, time_taken_seconds=200)
    cats = result["category_scores"]

    # Quantitative check
    quant = cats["Quantitative Aptitude"]
    assert quant["total"] == 5
    assert quant["attempted"] == 5
    assert quant["unattempted"] == 0
    assert quant["correct"] == 5
    assert quant["incorrect"] == 0
    assert quant["accuracy"] == 100.0
    assert quant["score"] == 100.0

    # Logical Reasoning check
    log_stats = cats["Logical Reasoning"]
    assert log_stats["total"] == 5
    assert log_stats["attempted"] == 3
    assert log_stats["unattempted"] == 2
    assert log_stats["correct"] == 2
    assert log_stats["incorrect"] == 1
    assert round(log_stats["accuracy"], 1) == 66.7
    assert log_stats["score"] == 40.0

    # Verbal check (unattempted)
    verbal = cats["Verbal Ability"]
    assert verbal["total"] == 5
    assert verbal["attempted"] == 0
    assert verbal["unattempted"] == 5
    assert verbal["correct"] == 0
    assert verbal["incorrect"] == 0
    assert verbal["accuracy"] == 0.0
    assert verbal["score"] == 0.0


def test_dynamic_strengths_and_weaknesses():
    """Verify high-scoring categories become strengths and low-scoring categories become weaknesses."""
    submitted = {}
    for q in APTITUDE_QUESTION_BANK:
        if q["category"] in ["Quantitative Aptitude", "Technical Problem Solving"]:
            submitted[q["id"]] = q["correct_option"]  # 100% score
        elif q["category"] == "Verbal Ability":
            wrong = [opt for opt in ["A", "B", "C", "D"] if opt != q["correct_option"]][0]
            submitted[q["id"]] = wrong  # 0% score

    result = AptitudeEvaluationService.evaluate_submission(submitted)
    strengths = " ".join(result["strengths"])
    weaknesses = " ".join(result["weaknesses"])

    assert "Quantitative Aptitude" in strengths
    assert "Technical Problem Solving" in strengths
    assert "Verbal Ability" in weaknesses


def test_get_questions_without_answers():
    """Verify AptitudeEvaluationService.get_questions returns questions without exposing answers."""
    questions = AptitudeEvaluationService.get_questions(include_answers=False)
    assert len(questions) == 20
    first = questions[0]
    assert "id" in first
    assert "category" in first
    assert "question_text" in first
    assert "options" in first
    assert "correct_option" not in first
    assert "explanation" not in first


def test_evaluate_dynamic_test_session(db_session):
    """Verify evaluating dynamic AptitudeTestSession using actual questions from database."""
    from app.models.aptitude_question import AptitudeQuestion
    from app.models.aptitude_test_session import AptitudeTestSession
    from datetime import datetime

    q1 = AptitudeQuestion(
        question="What is 2 + 2?",
        options=["2", "3", "4", "5"],
        correct_answer="4",
        category="Quantitative",
        difficulty="Easy"
    )
    q2 = AptitudeQuestion(
        question="What is 3 * 3?",
        options=["6", "8", "9", "12"],
        correct_answer="9",
        category="Quantitative",
        difficulty="Easy"
    )
    db_session.add_all([q1, q2])
    db_session.commit()
    db_session.refresh(q1)
    db_session.refresh(q2)

    session = AptitudeTestSession(
        session_id=987,
        question_ids=[q1.id, q2.id],
        user_answers={str(q1.id): "4", str(q2.id): "8"},
        start_time=datetime.utcnow(),
        duration_seconds=600,
        deadline=datetime.utcnow()
    )
    db_session.add(session)
    db_session.commit()
    db_session.refresh(session)

    res = AptitudeEvaluationService.evaluate_test_session(session, db_session, time_taken_seconds=90)
    assert res["total_questions"] == 2
    assert res["attempted_questions"] == 2
    assert res["correct_answers"] == 1
    assert res["incorrect_answers"] == 1
    assert res["accuracy"] == 50.0
    assert res["total_score"] == 50.0
    assert res["time_taken_seconds"] == 90


def test_api_submit_and_report_retrieval(client):
    """Verify submitting answers via API evaluates, saves, and can be retrieved via report endpoint."""
    client.use_session(99)
    answers = {
        "quant_1": "B",
        "quant_2": "A",
        "quant_3": "B",
        "log_1": "D",
        "verb_1": "B",
        "tech_1": "B"
    }
    payload = {
        "answers": answers,
        "time_taken_seconds": 125
    }

    # 1. Submit
    post_res = client.post("/api/v1/aptitude/submit/99", json=payload)
    assert post_res.status_code == 200
    post_data = post_res.json()
    assert post_data["session_id"] == 99
    assert post_data["total_questions"] == 20
    assert post_data["attempted_questions"] == 6
    assert post_data["correct_answers"] == 6
    assert post_data["accuracy"] == 100.0
    assert post_data["time_taken_seconds"] == 125
    assert "category_scores" in post_data
    assert len(post_data["strengths"]) > 0

    # 2. Get report
    get_res = client.get("/api/v1/aptitude/report/99")
    assert get_res.status_code == 200
    get_data = get_res.json()
    assert get_data["id"] == post_data["id"]
    assert get_data["total_score"] == post_data["total_score"]
    assert get_data["accuracy"] == 100.0
    assert get_data["attempted_questions"] == 6
    assert len(get_data["answers_summary"]) == 20


def test_api_history_retrieval(client):
    """Verify test history retrieves multiple attempts for a session in descending order."""
    client.use_session(101)
    session_id = 101

    # First attempt: 2 questions
    client.post(f"/api/v1/aptitude/submit/{session_id}", json={
        "answers": {"quant_1": "B", "quant_2": "A"},
        "time_taken_seconds": 50
    })

    # Second attempt: 4 questions
    client.post(f"/api/v1/aptitude/submit/{session_id}", json={
        "answers": {"quant_1": "B", "quant_2": "A", "log_1": "D", "verb_1": "B"},
        "time_taken_seconds": 110
    })

    history_res = client.get(f"/api/v1/aptitude/history/{session_id}")
    assert history_res.status_code == 200
    history_data = history_res.json()
    assert history_data["session_id"] == session_id
    assert history_data["total_attempts"] == 2
    assert len(history_data["attempts"]) == 2
    # Verify latest attempt is first
    assert history_data["attempts"][0]["attempted_questions"] == 4
    assert history_data["attempts"][1]["attempted_questions"] == 2


def test_legacy_submission_backward_compatibility(client):
    """Verify legacy submission format with section_scores remains supported."""
    client.use_session(102)
    legacy_payload = {
        "section_scores": {
            "quant": 85.0,
            "logical": 90.0,
            "verbal": 75.0,
            "technical": 95.0
        },
        "strengths": ["Logical Reasoning", "Data Structures"],
        "weaknesses": ["Verbal Ability"]
    }
    res = client.post("/api/v1/aptitude/submit/102", json=legacy_payload)
    assert res.status_code == 200
    data = res.json()
    assert data["session_id"] == 102
    assert data["total_score"] == 86.25
    assert "Logical Reasoning" in data["strengths"]
    assert data["total_questions"] >= 20
