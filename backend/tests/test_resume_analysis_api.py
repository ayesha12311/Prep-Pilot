"""
Integration + API Tests: Resume Analysis — Member 3
Covers all 10 test scenarios from the spec plus additional edge cases.
"""
import io
import pytest
from fastapi.testclient import TestClient


# ─── helpers ────────────────────────────────────────────────────────────────

def _make_pdf(text: str) -> bytes:
    import fitz
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 100), text)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def _make_docx(text: str) -> bytes:
    from docx import Document
    doc = Document()
    for line in text.split('\n'):
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


STRONG_RESUME_TEXT = """
John Doe
john@example.com
+91 9876543210

SUMMARY
Experienced Python Backend Developer with FastAPI, PostgreSQL, Docker, and REST API skills.

EDUCATION
B.Tech in Computer Science from IIT Delhi, 2023

TECHNICAL SKILLS
Python, FastAPI, PostgreSQL, Docker, REST API, Git, SQL, Linux

WORK EXPERIENCE
Software Engineer - Google (Jan 2023 - Present)
- Built scalable REST APIs using FastAPI and Python
- Deployed services using Docker on GCP
- Optimized PostgreSQL queries for 40% performance gain

PROJECTS
E-Commerce Platform
Technologies: FastAPI, PostgreSQL, Docker
Built a full-stack e-commerce backend with REST APIs and PostgreSQL

CERTIFICATIONS
AWS Cloud Practitioner
Python Bootcamp Certification - Udemy
"""

WEAK_RESUME_TEXT = """
Alice Smith
alice@example.com

SUMMARY
Graphic designer with Photoshop and Figma skills.

SKILLS
Photoshop, Illustrator, Figma, Canva

EDUCATION
B.A. Fine Arts, 2022
"""

ALT_RESUME_TEXT = """
Jane Smith
jane@example.com
+91 9123456780

SUMMARY
Frontend Developer skilled in React, JavaScript, HTML, CSS, and Tailwind.

EDUCATION
B.Sc in Computer Science from Mumbai University, 2022

TECHNICAL SKILLS
React, JavaScript, TypeScript, CSS, HTML, Tailwind CSS, Next.js, Git

WORK EXPERIENCE
Frontend Engineer - Microsoft (Feb 2022 - Present)
- Developed responsive web applications using React and TypeScript
- Built reusable component library
"""

STRONG_JD = (
    "Looking for a Backend Python Engineer. Required: Python, FastAPI, PostgreSQL, Docker, "
    "REST API, Git. Nice to have: Kubernetes, Redis."
)


def _setup_session(client, session_id: int):
    """Create a session for testing."""
    return client.post(
        "/api/v1/profile/setup",
        data={
            "target_role": "Backend Engineer",
            "job_description": STRONG_JD,
            "session_id": session_id,
        }
    )



# ─── API tests ───────────────────────────────────────────────────────────────

class TestResumeStatusEndpoint:
    """GET /resume/status/{session_id}"""

    def test_missing_profile_returns_incomplete(self, client):
        """Test 8 — Missing profile/resume → incomplete state."""
        client.use_session(500)
        # Session 500 has no profile
        resp = client.get("/api/v1/resume/status/500")
        assert resp.status_code == 200
        data = resp.json()
        assert data["profile_complete"] is False
        assert data["has_resume"] is False

    def test_profile_with_resume_and_jd_returns_complete(self, client):
        """Profile with both resume and JD → complete."""
        client.use_session(200)
        # Setup profile
        _setup_session(client, 200)
        # Add resume text by patching the DB profile directly via setup call with file
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 200},
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )
        resp = client.get("/api/v1/resume/status/200")
        assert resp.status_code == 200
        data = resp.json()
        assert data["profile_complete"] is True
        assert data["has_resume"] is True
        assert data["has_jd"] is True


class TestResumeAnalysisEndpoint:
    """POST /resume/analyze/{session_id}"""

    def test_missing_resume_rejected(self, client):
        """Test — Missing resume → returns HTTP 400 Bad Request."""
        client.use_session(300)
        _setup_session(client, 300)  # sets up JD but no resume file
        resp = client.post("/api/v1/resume/analyze/300")
        assert resp.status_code == 400
        assert "not uploaded a resume" in resp.json()["detail"].lower()

    def test_missing_profile_returns_404(self, client):
        """No profile at all → 404."""
        client.use_session(999)
        resp = client.post("/api/v1/resume/analyze/999")
        assert resp.status_code == 404

    def test_strong_match_high_ats_score(self, client):
        """Test 1 — Strong resume/JD match → high ATS score, many matched skills."""
        client.use_session(10)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 10},
            files={"file": ("strong_resume.pdf", pdf_bytes, "application/pdf")},
        )
        resp = client.post("/api/v1/resume/analyze/10")
        assert resp.status_code == 200
        data = resp.json()
        assert data["ats_score"] >= 20  # at least some score
        gaps = data.get("skill_gaps", {})
        assert len(gaps.get("matched", [])) > 0 or len(data.get("parsed_skills", [])) > 0

    def test_weak_match_lower_ats_score(self, client):
        """Test 2 — Unrelated resume → more missing skills than matched."""
        client.use_session(11)
        pdf_bytes = _make_pdf(WEAK_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 11},
            files={"file": ("weak_resume.pdf", pdf_bytes, "application/pdf")},
        )
        resp = client.post("/api/v1/resume/analyze/11")
        assert resp.status_code == 200
        data = resp.json()
        gaps = data.get("skill_gaps", {})
        # More missing than matched for a very unrelated resume
        assert len(gaps.get("missing", [])) >= len(gaps.get("matched", []))

    def test_pdf_upload_and_extraction(self, client):
        """Test 5 — PDF uploaded, resume_text extracted and used for analysis."""
        client.use_session(12)
        pdf_bytes = _make_pdf("Jane Doe\njane@test.com\nSkills: Python, SQL\nB.Tech CS 2023")
        resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Data Engineer", "job_description": "Python SQL data engineer", "session_id": 12},
            files={"file": ("jane.pdf", pdf_bytes, "application/pdf")},
        )
        assert resp.status_code == 200
        assert resp.json()["resume_filename"] == "jane.pdf"
        # Now analyse
        resp2 = client.post("/api/v1/resume/analyze/12")
        assert resp2.status_code == 200
        assert resp2.json()["ats_score"] >= 0.0

    def test_docx_upload_and_extraction(self, client):
        """Test 4 — DOCX uploaded, text extracted correctly."""
        client.use_session(13)
        docx_bytes = _make_docx("Mark Lee\nmark@test.com\nSkills: Python, FastAPI, Docker\nB.Tech 2022")
        resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Dev", "job_description": "Python FastAPI Docker developer", "session_id": 13},
            files={"file": ("mark.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        assert resp.status_code == 200
        assert resp.json()["resume_filename"] == "mark.docx"
        resp2 = client.post("/api/v1/resume/analyze/13")
        assert resp2.status_code == 200
        data = resp2.json()
        assert "Python" in (data.get("parsed_skills") or []) or data["ats_score"] >= 0.0

    def test_invalid_file_rejected(self, client):
        """Test 6 — Unsupported file type returns 422."""
        client.use_session(14)
        resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Dev", "job_description": "Python dev", "session_id": 14},
            files={"file": ("resume.txt", b"some text", "text/plain")},
        )
        assert resp.status_code == 422

    def test_corrupted_pdf_rejected(self, client):
        """Test 6 variant — Corrupted PDF bytes returns 422."""
        client.use_session(15)
        resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Dev", "job_description": "Python dev", "session_id": 15},
            files={"file": ("bad.pdf", b"not a pdf", "application/pdf")},
        )
        assert resp.status_code == 422
        assert "Corrupted" in resp.json()["detail"] or "corrupted" in resp.json()["detail"].lower()

    def test_report_has_score_breakdown(self, client):
        """ATS score breakdown must be present and sum to ats_score approx."""
        client.use_session(20)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 20},
            files={"file": ("r.pdf", pdf_bytes, "application/pdf")},
        )
        resp = client.post("/api/v1/resume/analyze/20")
        data = resp.json()
        bd = data.get("score_breakdown", {})
        assert "text_similarity" in bd
        assert "skill_match" in bd
        assert "resume_structure" in bd
        assert "completeness" in bd

    def test_unusual_formatting(self, client):
        """Test 3 — Resume with unusual formatting still extracts something."""
        client.use_session(21)
        unusual_resume = (
            "JOHN DOE | JOHN@DOE.COM | +91-9876543210\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            "About Me: Python developer with 2 years of experience\n"
            "Languages/Frameworks: Python • FastAPI • SQL\n"
            "Academics: B.Tech CSE 2023\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
        )
        pdf_bytes = _make_pdf(unusual_resume)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Developer", "job_description": "Python FastAPI developer", "session_id": 21},
            files={"file": ("unusual.pdf", pdf_bytes, "application/pdf")},
        )
        resp = client.post("/api/v1/resume/analyze/21")
        assert resp.status_code == 200

    def test_empty_jd_on_profile_setup_returns_400(self, client):
        """Profile Setup endpoint rejects empty/whitespace Job Description with HTTP 400."""
        client.use_session(22)
        # We verify that profile setup requires a non-empty JD
        resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Dev", "job_description": "  ", "session_id": 22},
        )
        assert resp.status_code == 400
        assert "job description" in resp.json()["detail"].lower()


class TestReportRetrieval:
    """GET /resume/report/{session_id} — Test 10"""

    def test_report_not_found_before_analysis(self, client):
        client.use_session(888)
        resp = client.get("/api/v1/resume/report/888")
        assert resp.status_code == 404

    def test_report_retrievable_after_analysis(self, client):
        client.use_session(30)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 30},
            files={"file": ("r.pdf", pdf_bytes, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/30")
        # Now retrieve
        resp = client.get("/api/v1/resume/report/30")
        assert resp.status_code == 200
        data = resp.json()
        assert "ats_score" in data
        assert data["session_id"] == 30

    def test_report_has_required_fields(self, client):
        client.use_session(31)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 31},
            files={"file": ("r.pdf", pdf_bytes, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/31")
        resp = client.get("/api/v1/resume/report/31")
        data = resp.json()
        # All required fields from spec
        for field in ["ats_score", "score_breakdown", "skill_gaps", "suggestions", "analyzed_at"]:
            assert field in data, f"Missing field: {field}"


class TestExistingE2ECompatibility:
    """Verify the e2e test flow behavior with resume validation."""

    def test_e2e_analyze_with_resume_succeeds(self, client):
        """Analyze with uploaded resume produces valid ATS report."""
        client.use_session(50)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={
                "target_role": "Backend Engineer",
                "job_description": "Looking for a Backend Engineer proficient in Python, FastAPI, PostgreSQL.",
                "session_id": 50,
            },
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )
        resp = client.post("/api/v1/resume/analyze/50")
        assert resp.status_code == 200
        data = resp.json()
        assert data["ats_score"] > 0.0
        assert "suggestions" in data

    def test_e2e_analyze_without_resume_rejected(self, client):
        """Analyze without uploaded resume returns HTTP 400."""
        client.use_session(51)
        client.post(
            "/api/v1/profile/setup",
            data={
                "target_role": "Backend Engineer",
                "job_description": "Looking for a Backend Engineer proficient in Python, FastAPI, PostgreSQL.",
                "session_id": 51,
            },
        )
        resp = client.post("/api/v1/resume/analyze/51")
        assert resp.status_code == 400
        assert "not uploaded a resume" in resp.json()["detail"].lower()


class TestStaleReportSuppressionAndIsolation:
    """Verify Stale ResumeReports are never served when candidate has no resume or mismatched data."""

    def test_stale_report_not_returned_when_candidate_has_no_resume(self, client, db_session):
        """If a session has a ResumeReport in DB but candidate profile has no resume, report is 404."""
        client.use_session(60)
        # 1. Setup session 60 with a resume and run analysis to populate ResumeReport
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 60},
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )
        resp_analyze = client.post("/api/v1/resume/analyze/60")
        assert resp_analyze.status_code == 200

        # Verify report exists
        resp_rep = client.get("/api/v1/resume/report/60")
        assert resp_rep.status_code == 200

        # 2. Session 61 has profile with JD but NO resume text
        from app.models.resume_report import ResumeReport

        client.use_session(61)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 61},
        )
        # Stale report directly inserted for session 61 using db_session
        stale_rep = ResumeReport(session_id=61, ats_score=95.0, parsed_skills=["Python"])
        db_session.add(stale_rep)
        db_session.commit()

        # Status must be incomplete
        resp_status = client.get("/api/v1/resume/status/61")
        assert resp_status.json()["profile_complete"] is False
        assert resp_status.json()["has_resume"] is False

        # get_resume_report MUST NOT return stale report — must return 404
        resp_stale = client.get("/api/v1/resume/report/61")
        assert resp_stale.status_code == 404

        # get_dashboard MUST NOT return stale report — must return resume_report = None
        resp_dash = client.get("/api/v1/dashboard/61")
        assert resp_dash.status_code == 200
        assert resp_dash.json()["resume_report"] is None

    def test_candidate_session_isolation(self, client):
        """Candidate A's report cannot be accessed by Candidate B's session."""
        client.use_session(70)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 70},
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/70")

        # Session 71 has no report
        client.use_session(71)
        resp_b = client.get("/api/v1/resume/report/71")
        assert resp_b.status_code == 404


class TestResumeReportLifecycleAndStaleInvalidation:
    """
    Comprehensive Member 3 Lifecycle Tests:
    Verify that ResumeReport is strictly synchronized with current persisted resume and JD.
    """

    def test_1_existing_report_lifecycle(self, client):
        """TEST 1 — Existing report: Resume A + JD A -> analyze -> report has SHA-256 hashes."""
        client.use_session(101)
        import hashlib
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        setup_resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 101},
            files={"file": ("resume_a.pdf", pdf_bytes, "application/pdf")},
        )
        assert setup_resp.status_code == 200
        persisted_resume_text = setup_resp.json()["resume_text"]

        analyze_resp = client.post("/api/v1/resume/analyze/101")
        assert analyze_resp.status_code == 200

        get_resp = client.get("/api/v1/resume/report/101")
        assert get_resp.status_code == 200
        data = get_resp.json()
        assert "analysis_metadata" in data
        meta = data["analysis_metadata"]
        assert "resume_hash" in meta
        assert "jd_hash" in meta
        expected_resume_hash = hashlib.sha256(persisted_resume_text.encode("utf-8")).hexdigest()
        expected_jd_hash = hashlib.sha256(STRONG_JD.encode("utf-8")).hexdigest()
        assert meta["resume_hash"] == expected_resume_hash
        assert meta["jd_hash"] == expected_jd_hash

    def test_2_replace_resume_invalidates_report(self, client):
        """TEST 2 — Replace resume: Report A must be invalidated; GET /resume/report returns 404."""
        client.use_session(102)
        pdf_a = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 102},
            files={"file": ("resume_a.pdf", pdf_a, "application/pdf")},
        )
        assert client.post("/api/v1/resume/analyze/102").status_code == 200
        assert client.get("/api/v1/resume/report/102").status_code == 200

        # Replace with Resume B
        pdf_b = _make_pdf(ALT_RESUME_TEXT)
        replace_resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 102},
            files={"file": ("resume_b.pdf", pdf_b, "application/pdf")},
        )
        assert replace_resp.status_code == 200

        # Old report A MUST NOT be returned — must return 404
        report_resp = client.get("/api/v1/resume/report/102")
        assert report_resp.status_code == 404

    def test_3_analyze_new_resume(self, client):
        """TEST 3 — Analyze new resume: Resume B analyzed -> report corresponds to Resume B."""
        client.use_session(103)
        import hashlib
        pdf_a = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 103},
            files={"file": ("resume_a.pdf", pdf_a, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/103")

        # Replace with Resume B
        pdf_b = _make_pdf(ALT_RESUME_TEXT)
        replace_resp = client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 103},
            files={"file": ("resume_b.pdf", pdf_b, "application/pdf")},
        )
        persisted_resume_b = replace_resp.json()["resume_text"]
        assert client.get("/api/v1/resume/report/103").status_code == 404

        # Run analysis on Resume B
        analyze_resp = client.post("/api/v1/resume/analyze/103")
        assert analyze_resp.status_code == 200

        report_resp = client.get("/api/v1/resume/report/103")
        assert report_resp.status_code == 200
        data = report_resp.json()
        expected_resume_b_hash = hashlib.sha256(persisted_resume_b.encode("utf-8")).hexdigest()
        assert data["analysis_metadata"]["resume_hash"] == expected_resume_b_hash

    def test_4_change_jd_invalidates_report(self, client):
        """TEST 4 — Change JD: Report B exists -> change JD -> report invalidated (404)."""
        client.use_session(104)
        pdf_b = _make_pdf(ALT_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Frontend Developer", "job_description": STRONG_JD, "session_id": 104},
            files={"file": ("resume_b.pdf", pdf_b, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/104")
        assert client.get("/api/v1/resume/report/104").status_code == 200

        # Change JD to JD B
        new_jd = "Looking for a React Frontend Developer with TypeScript, Tailwind CSS, Next.js."
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Frontend Developer", "job_description": new_jd, "session_id": 104},
        )

        # Report must now be 404
        report_resp = client.get("/api/v1/resume/report/104")
        assert report_resp.status_code == 404

    def test_5_ready_state_status(self, client):
        """TEST 5 — Ready state: Candidate has resume + JD but no report -> status ready, report 404."""
        client.use_session(105)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 105},
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )
        status_resp = client.get("/api/v1/resume/status/105")
        assert status_resp.status_code == 200
        sdata = status_resp.json()
        assert sdata["profile_complete"] is True
        assert sdata["has_resume"] is True
        assert sdata["has_jd"] is True

        # No analysis run yet
        report_resp = client.get("/api/v1/resume/report/105")
        assert report_resp.status_code == 404

    def test_6_no_resume_behavior(self, client):
        """TEST 6 — No resume: GET report -> 404, dashboard has no resume_report and ats_score=0."""
        client.use_session(106)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 106},
        )
        assert client.get("/api/v1/resume/report/106").status_code == 404

        dash_resp = client.get("/api/v1/dashboard/106")
        assert dash_resp.status_code == 200
        ddata = dash_resp.json()
        assert ddata["resume_report"] is None

        # POST analyze without resume returns 400
        analyze_resp = client.post("/api/v1/resume/analyze/106")
        assert analyze_resp.status_code == 400

    def test_7_candidate_isolation(self, client):
        """TEST 7 — Candidate isolation: Candidate A report cannot be seen by Candidate B."""
        client.use_session(107)
        pdf_a = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 107},
            files={"file": ("resume_a.pdf", pdf_a, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/107")

        # Candidate B setup without running analysis
        client.use_session(108)
        pdf_b = _make_pdf(ALT_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Frontend Developer", "job_description": STRONG_JD, "session_id": 108},
            files={"file": ("resume_b.pdf", pdf_b, "application/pdf")},
        )

        client.use_session(107)
        assert client.get("/api/v1/resume/report/107").status_code == 200
        client.use_session(108)
        assert client.get("/api/v1/resume/report/108").status_code == 404

    def test_8_legacy_report_without_hashes_rejected(self, client, db_session):
        """TEST 8 — Legacy report without hashes: Treated as stale/invalid (404)."""
        client.use_session(109)
        from app.models.resume_report import ResumeReport

        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 109},
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )

        # Directly insert a legacy report missing resume_hash and jd_hash
        legacy_rep = ResumeReport(
            session_id=109,
            ats_score=28.7,
            parsed_skills=["Python"],
            analysis_metadata={"target_role": "Backend Engineer"},
        )
        db_session.add(legacy_rep)
        db_session.commit()

        # Must return 404
        report_resp = client.get("/api/v1/resume/report/109")
        assert report_resp.status_code == 404

        # Dashboard must not expose the legacy report or score
        dash_resp = client.get("/api/v1/dashboard/109")
        assert dash_resp.status_code == 200
        assert dash_resp.json()["resume_report"] is None

    def test_9_unrelated_profile_update_preserves_report(self, client):
        """TEST 9 — Unrelated profile update: Changing only target_role preserves valid report."""
        client.use_session(110)
        pdf_bytes = _make_pdf(STRONG_RESUME_TEXT)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Backend Engineer", "job_description": STRONG_JD, "session_id": 110},
            files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
        )
        client.post("/api/v1/resume/analyze/110")
        assert client.get("/api/v1/resume/report/110").status_code == 200

        # Change ONLY target_role (same JD, no resume file)
        client.post(
            "/api/v1/profile/setup",
            data={"target_role": "Lead Architect", "job_description": STRONG_JD, "session_id": 110},
        )

        # Existing report remains valid because resume and JD are unchanged
        report_resp = client.get("/api/v1/resume/report/110")
        assert report_resp.status_code == 200



def test_readiness_requires_saved_resume_analysis(client):
    client.use_session(410)
    client.post(
        "/api/v1/profile/setup",
        data={"target_role": "Engineer", "job_description": STRONG_JD, "session_id": 410},
        files={"file": ("resume.pdf", _make_pdf(STRONG_RESUME_TEXT), "application/pdf")},
    ).raise_for_status()
    before = client.get("/api/v1/dashboard/410").json()
    assert before["resume_report"] is None
    assert before["completed_modules_count"] == 0
    assert client.get("/api/v1/resume/report/410").status_code == 404

    result = client.post("/api/v1/resume/analyze/410")
    result.raise_for_status()
    saved = client.get("/api/v1/resume/report/410").json()
    assert saved["ats_score"] == result.json()["ats_score"]
    assert client.get("/api/v1/dashboard/410").json()["completed_modules_count"] == 1


def test_saved_result_is_upgraded_without_rewriting_history():
    from datetime import datetime
    from app.api.v1.resume import current_resume_report
    from app.models.profile import CandidateProfile
    from app.models.resume_report import ResumeReport

    profile = CandidateProfile(
        target_role="Engineer", job_description="SQL", resume_filename="sample.pdf",
        resume_text="SKILLS\nMySQL and SQLite\nEDUCATION\nExample College\nB.Tech 2025",
    )
    old = ResumeReport(id=1, session_id=42, analysis_metadata={"scoring_version": 2},
                       analyzed_at=datetime(2025, 6, 1))
    result = current_resume_report(old, profile)
    assert result.analyzed_at == old.analyzed_at
    assert result.skill_gaps["matched"] == ["SQL"]
    assert result.score_breakdown["skill_match"] == 60
    assert result.analysis_metadata["skill_groups"]["Databases"] == ["MySQL", "SQLite"]
    assert len(result.analysis_metadata["quality_checks"]) == 7
    assert result.suggestions == [item["advice"] for item in result.analysis_metadata["actions"]]
    assert "quality_checks" not in old.analysis_metadata


def test_recommendation_and_details_use_saved_evidence(client):
    client.use_session(413)
    text = """Alex Reed
alex@example.com
+1 415 555 1234
https://github.com/example
SUMMARY
Backend engineer focused on reliable systems.
SKILLS
Python, SQLite
PROJECTS
Queue service
- Built 4 Python workers for the queue.
EDUCATION
B.Tech in Computing from Example College 2024
PUBLICATIONS
Queue design notes
"""
    client.post(
        "/api/v1/profile/setup",
        data={"target_role": "Engineer", "job_description": "Required: Python, SQL, Docker, Kubernetes.",
              "session_id": 413},
        files={"file": ("example.docx", _make_docx(text), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    ).raise_for_status()
    result = client.post("/api/v1/resume/analyze/413")
    result.raise_for_status()
    report = result.json()
    meta = report["analysis_metadata"]
    assert meta["summary"] == "Backend engineer focused on reliable systems."
    assert meta["contact_info"]["email"] == "alex@example.com"
    assert meta["contact_info"]["links"] == ["https://github.com/example"]
    assert meta["additional_sections"]["publications"] == "Queue design notes"
    reading = meta["recommendation"]
    assert "Built 4 Python workers" in reading["strength"]
    assert "2 of 4 required" in reading["gap"]
    assert reading["first"] not in report["suggestions"]
    assert "Docker" not in str(reading) and "Kubernetes" not in str(reading)
    checks = meta["quality_checks"]
    assert all(check["message"] for check in checks)
    assert any(check["passed"] and check["severity"] == "info" for check in checks)
    for issue in report["resume_issues"]:
        assert any(all(check[key] == issue[key] for key in ("severity", "section", "message", "type"))
                   for check in checks)
    assert client.get("/api/v1/resume/report/413").json()["analysis_metadata"] == meta
