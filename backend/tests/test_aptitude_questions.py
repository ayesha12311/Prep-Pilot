import pytest
from app.seed_questions import seed_questions


def test_seed_questions(db_session):
    count = seed_questions(db_session)
    assert count > 0


def test_create_question(client):
    payload = {
        "question": "What is 15% of 200?",
        "options": ["20", "30", "40", "50"],
        "correct_answer": "30",
        "category": "Quantitative",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "Data Analyst"],
        "explanation": "15% of 200 = 0.15 * 200 = 30."
    }
    response = client.post("/api/v1/aptitude/questions", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["id"] is not None
    assert data["question"] == payload["question"]
    assert data["correct_answer"] == "30"
    assert "role_tags" in data
    assert "created_at" in data


def test_get_all_questions(client, db_session):
    seed_questions(db_session)
    response = client.get("/api/v1/aptitude/questions")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 1


def test_get_question_by_id(client):
    # First create a question
    payload = {
        "question": "What is the primary key in SQL?",
        "options": ["Unique Identifier", "Duplicate Column", "Random Text", "None"],
        "correct_answer": "Unique Identifier",
        "category": "SQL",
        "difficulty": "Easy",
        "role_tags": ["SQL Developer"]
    }
    create_res = client.post("/api/v1/aptitude/questions", json=payload)
    q_id = create_res.json()["id"]

    # Fetch by ID
    get_res = client.get(f"/api/v1/aptitude/questions/{q_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == q_id
    assert get_res.json()["question"] == payload["question"]


def test_filter_by_category(client):
    # Create specific SQL question
    payload = {
        "question": "Which SQL clause is used to filter records?",
        "options": ["WHERE", "GROUP BY", "ORDER BY", "HAVING"],
        "correct_answer": "WHERE",
        "category": "SQL",
        "difficulty": "Easy",
        "role_tags": ["SQL Developer"]
    }
    client.post("/api/v1/aptitude/questions", json=payload)

    response = client.get("/api/v1/aptitude/questions?category=SQL")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 1
    for q in data:
        assert q["category"].lower() == "sql"


def test_filter_by_difficulty(client):
    payload = {
        "question": "Complex Algorithm Question?",
        "options": ["Ans A", "Ans B", "Ans C", "Ans D"],
        "correct_answer": "Ans A",
        "category": "Algorithms",
        "difficulty": "Hard",
        "role_tags": ["Software Developer"]
    }
    client.post("/api/v1/aptitude/questions", json=payload)

    response = client.get("/api/v1/aptitude/questions?difficulty=Hard")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 1
    for q in data:
        assert q["difficulty"] == "Hard"


def test_filter_by_role(client):
    payload = {
        "question": "What is React Virtual DOM?",
        "options": ["Opt A", "Opt B", "Opt C", "Opt D"],
        "correct_answer": "Opt A",
        "category": "React",
        "difficulty": "Medium",
        "role_tags": ["Frontend Developer", "Full Stack Developer"]
    }
    client.post("/api/v1/aptitude/questions", json=payload)

    response = client.get("/api/v1/aptitude/questions?role=Frontend Developer")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 1
    for q in data:
        assert any("frontend" in r.lower() for r in q["role_tags"])


def test_combined_filtering(client):
    payload = {
        "question": "Unique System Design Question?",
        "options": ["Choice 1", "Choice 2"],
        "correct_answer": "Choice 1",
        "category": "System Design",
        "difficulty": "Hard",
        "role_tags": ["Backend Developer"]
    }
    client.post("/api/v1/aptitude/questions", json=payload)

    response = client.get("/api/v1/aptitude/questions?category=System Design&difficulty=Hard&role=Backend Developer")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 1
    q = data[0]
    assert q["category"] == "System Design"
    assert q["difficulty"] == "Hard"


def test_random_questions_student_view(client):
    # Ensure random questions endpoint does NOT expose correct_answer before submission
    response = client.get("/api/v1/aptitude/questions/random?limit=5")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    for q in data:
        assert "question" in q
        assert "options" in q
        assert "category" in q
        assert "difficulty" in q
        assert "correct_answer" not in q  # Student view security!


def test_update_question(client):
    payload = {
        "question": "Initial question text?",
        "options": ["Choice A", "Choice B"],
        "correct_answer": "Choice A",
        "category": "OOP",
        "difficulty": "Easy"
    }
    created = client.post("/api/v1/aptitude/questions", json=payload).json()
    q_id = created["id"]

    update_payload = {
        "question": "Updated question text?",
        "difficulty": "Medium"
    }
    update_res = client.put(f"/api/v1/aptitude/questions/{q_id}", json=update_payload)
    assert update_res.status_code == 200
    updated_data = update_res.json()
    assert updated_data["question"] == "Updated question text?"
    assert updated_data["difficulty"] == "Medium"
    assert updated_data["category"] == "OOP"


def test_delete_question(client):
    payload = {
        "question": "Temporary Question?",
        "options": ["A", "B"],
        "correct_answer": "A",
        "category": "Verbal Ability",
        "difficulty": "Easy"
    }
    created = client.post("/api/v1/aptitude/questions", json=payload).json()
    q_id = created["id"]

    delete_res = client.delete(f"/api/v1/aptitude/questions/{q_id}")
    assert delete_res.status_code == 200

    # Verify 404 on get
    get_res = client.get(f"/api/v1/aptitude/questions/{q_id}")
    assert get_res.status_code == 404


def test_invalid_question_validation(client):
    # Empty question
    res1 = client.post("/api/v1/aptitude/questions", json={
        "question": "   ",
        "options": ["A", "B"],
        "correct_answer": "A",
        "category": "SQL",
        "difficulty": "Easy"
    })
    assert res1.status_code == 422

    # Insufficient options (<2)
    res2 = client.post("/api/v1/aptitude/questions", json={
        "question": "Valid Question?",
        "options": ["A"],
        "correct_answer": "A",
        "category": "SQL",
        "difficulty": "Easy"
    })
    assert res2.status_code == 422

    # Correct answer not in options
    res3 = client.post("/api/v1/aptitude/questions", json={
        "question": "Valid Question?",
        "options": ["A", "B"],
        "correct_answer": "C",
        "category": "SQL",
        "difficulty": "Easy"
    })
    assert res3.status_code == 422

    # Invalid difficulty
    res4 = client.post("/api/v1/aptitude/questions", json={
        "question": "Valid Question?",
        "options": ["A", "B"],
        "correct_answer": "A",
        "category": "SQL",
        "difficulty": "SuperHard"
    })
    assert res4.status_code == 422


def test_question_not_found(client):
    assert client.get("/api/v1/aptitude/questions/999999").status_code == 404
    assert client.put("/api/v1/aptitude/questions/999999", json={"question": "Test"}).status_code == 404
    assert client.delete("/api/v1/aptitude/questions/999999").status_code == 404
