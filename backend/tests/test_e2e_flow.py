"""
E2E Flow Tests — updated to supply real resume data through Profile Setup.

Background
----------
The legacy version of these tests omitted a resume file, relying on a now-removed
placeholder that auto-generated fake resume text for empty profiles.  The current
real pipeline correctly returns ats_score = 0.0 for an empty resume, so a session
with no resume never counts as a completed module.

Fix (test-only, no production code changed)
-------------------------------------------
Both tests that depend on a non-zero ATS score now build a minimal in-memory DOCX
via python-docx and upload it through the /api/v1/profile/setup endpoint (the
single source of truth for resume data, per the architecture rule).
"""

import io
import pytest
from docx import Document


# ---------------------------------------------------------------------------
# Helper: build a minimal DOCX bytes object with real resume-like content
# ---------------------------------------------------------------------------

def _make_resume_docx(skills: list[str], target_role: str) -> bytes:
    """Return the raw bytes of a minimal DOCX file.

    The content is realistic enough for the ATS pipeline to extract skills and
    produce a non-zero score.  It is intentionally simple — this is a test
    fixture, not a real resume.
    """
    doc = Document()
    doc.add_heading(f"Jane Doe — {target_role}", level=1)
    doc.add_paragraph("Email: jane.doe@example.com | Phone: 555-0100")

    doc.add_heading("Summary", level=2)
    doc.add_paragraph(
        f"Experienced {target_role} with 5 years of professional software development. "
        "Strong background in designing scalable backend systems and REST APIs."
    )

    doc.add_heading("Skills", level=2)
    doc.add_paragraph(", ".join(skills))

    doc.add_heading("Experience", level=2)
    doc.add_paragraph(
        "Senior Software Engineer — Acme Corp (2021–Present)\n"
        f"• Built microservices in Python / FastAPI serving 1 M+ daily requests.\n"
        f"• Designed PostgreSQL schemas and optimized SQL queries.\n"
        "• Led migration to REST API architecture reducing latency by 40 %."
    )

    doc.add_heading("Education", level=2)
    doc.add_paragraph("B.Sc. Computer Science — State University, 2019")

    doc.add_heading("Projects", level=2)
    doc.add_paragraph(
        "Open-source REST API toolkit (Python, FastAPI, PostgreSQL) — "
        "500+ GitHub stars."
    )

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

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
    # Auth setup: act as the newly registered user and use their real session id
    client.headers["Authorization"] = f"Bearer {token_data['access_token']}"
    sid = token_data["session_id"]

    # Step 2: Candidate Login
    login_payload = {
        "email": "e2e_candidate@example.com",
        "password": "SecurePassword123!"
    }
    login_response = client.post("/api/v1/auth/login", json=login_payload)
    assert login_response.status_code == 200

    # Step 3, 4, 5: Profile Setup (Target Role + Pasted JD + Resume File)
    # A real DOCX resume is uploaded so the analysis pipeline has actual data
    # and can produce a non-zero ATS score.  This is the only place resume data
    # enters the system (architecture rule: single source of truth).
    jd_text = (
        "Looking for a Backend Engineer proficient in "
        "Python, FastAPI, PostgreSQL, SQL, Microservices, and REST APIs."
    )
    resume_skills = ["Python", "FastAPI", "PostgreSQL", "SQL", "Microservices", "REST APIs"]
    resume_bytes = _make_resume_docx(resume_skills, target_role="Backend Engineer")

    profile_response = client.post(
        "/api/v1/profile/setup",
        data={
            "target_role": "Backend Engineer",
            "job_description": jd_text,
            "session_id": sid,  # ignored by the server; the active session is used
        },
        files={"file": ("resume.docx", resume_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert profile_response.status_code == 200
    assert profile_response.json()["target_role"] == "Backend Engineer"

    # Step 6, 7, 8: Resume Analysis (ATS Score + Skill Gap + Suggestions)
    resume_analysis_response = client.post(f"/api/v1/resume/analyze/{sid}")
    assert resume_analysis_response.status_code == 200
    resume_data = resume_analysis_response.json()
    # With a real resume that matches the JD, the ATS score must be > 0
    assert resume_data["ats_score"] > 0.0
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
    aptitude_response = client.post(f"/api/v1/aptitude/submit/{sid}", json=aptitude_payload)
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
    interview_response = client.post(f"/api/v1/interview/submit/{sid}", json=interview_payload)
    assert interview_response.status_code == 200

    # Step 11: Open Dashboard - Verify Separate Reports & Overall Readiness Score
    dashboard_response = client.get(f"/api/v1/dashboard/{sid}")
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
    client.use_session(99)
    # Profile with no completed aptitude or interview modules.
    # A real resume is uploaded so resume analysis counts as a completed module
    # (ats_score > 0).  Aptitude and interview are deliberately omitted.
    jd_text = "Seeking Python, Machine Learning, and Data Analysis expert."
    resume_skills = ["Python", "Machine Learning", "Data Analysis", "Pandas", "NumPy"]
    resume_bytes = _make_resume_docx(resume_skills, target_role="Data Scientist")

    client.post(
        "/api/v1/profile/setup",
        data={
            "target_role": "Data Scientist",
            "job_description": jd_text,
            "session_id": 99,
        },
        files={"file": ("resume.docx", resume_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    client.post("/api/v1/resume/analyze/99")

    dashboard_response = client.get("/api/v1/dashboard/99")
    assert dashboard_response.status_code == 200
    db_data = dashboard_response.json()

    assert db_data["resume_report"] is not None
    assert db_data["aptitude_report"] is None
    assert db_data["interview_report"] is None
    assert db_data["completed_modules_count"] == 1
    assert db_data["overall_readiness_score"] >= 0.0
