def test_full_prep_pilot_e2e_flow(client):
    # Step 1: Candidate Registration
    reg_payload = {
        "email": "e2e_candidate@example.com",
        "password": "SecurePassword123!",
        "full_name": "Jane Doe"
    }
    reg_response = client.post("/api/v1/auth/register", json=reg_payload)
    assert reg_response.status_code == 200
    token_data = reg_response.json()
    assert "access_token" in token_data

    # Step 2: Candidate Login
    login_payload = {
        "email": "e2e_candidate@example.com",
        "password": "SecurePassword123!"
    }
    login_response = client.post("/api/v1/auth/login", json=login_payload)
    assert login_response.status_code == 200

    # Step 3, 4, 5: Profile Setup (Target Role + Pasted JD + Resume Text)
    profile_data = {
        "target_role": "Backend Engineer",
        "job_description": "Looking for a Backend Engineer proficient in Python, FastAPI, PostgreSQL, SQL, Microservices, and REST APIs.",
        "session_id": 1
    }
    profile_response = client.post(
        "/api/v1/profile/setup",
        data=profile_data
    )
    assert profile_response.status_code == 200
    assert profile_response.json()["target_role"] == "Backend Engineer"

    # Step 6, 7, 8: Resume Analysis (ATS Score + Skill Gap + Suggestions)
    resume_analysis_response = client.post("/api/v1/resume/analyze/1")
    assert resume_analysis_response.status_code == 200
    resume_data = resume_analysis_response.json()
    assert resume_data["ats_score"] >= 0.0
    assert "suggestions" in resume_data

    # Step 9: Submit Aptitude Test
    aptitude_payload = {
        "section_scores": {
            "quant": 85.0,
            "logical": 90.0,
            "verbal": 75.0,
            "technical": 95.0
        },
        "strengths": ["Technical", "Logical"],
        "weaknesses": ["Verbal"]
    }
    aptitude_response = client.post("/api/v1/aptitude/submit/1", json=aptitude_payload)
    assert aptitude_response.status_code == 200
    assert aptitude_response.json()["total_score"] > 80.0

    # Step 10: Submit Interview Result
    interview_payload = {
        "mode": "AI",
        "content_score": 88.0,
        "communication_score": 82.0,
        "delivery_score": 85.0,
        "feedback": "Great technical clarity and pace.",
        "suggestions": ["Provide more concrete metrics in project descriptions."]
    }
    interview_response = client.post("/api/v1/interview/submit/1", json=interview_payload)
    assert interview_response.status_code == 200

    # Step 11: Open Dashboard - Verify Separate Reports & Overall Readiness Score
    dashboard_response = client.get("/api/v1/dashboard/1")
    assert dashboard_response.status_code == 200
    db_data = dashboard_response.json()

    # Verify reports remain separate and transparent
    assert db_data["resume_report"] is not None
    assert db_data["aptitude_report"] is not None
    assert db_data["interview_report"] is not None

    # Verify overall readiness score
    assert db_data["overall_readiness_score"] > 0.0
    assert db_data["completed_modules_count"] == 3


def test_dashboard_with_missing_modules(client):
    """Verify that missing/incomplete modules do NOT break dashboard rendering."""
    # Profile with no completed aptitude or interview modules
    profile_data = {
        "target_role": "Data Scientist",
        "job_description": "Seeking Python, Machine Learning, and Data Analysis expert.",
        "session_id": 99
    }
    client.post("/api/v1/profile/setup", data=profile_data)
    client.post("/api/v1/resume/analyze/99")

    dashboard_response = client.get("/api/v1/dashboard/99")
    assert dashboard_response.status_code == 200
    db_data = dashboard_response.json()

    assert db_data["resume_report"] is not None
    assert db_data["aptitude_report"] is None
    assert db_data["interview_report"] is None
    assert db_data["completed_modules_count"] == 1
    assert db_data["overall_readiness_score"] >= 0.0
