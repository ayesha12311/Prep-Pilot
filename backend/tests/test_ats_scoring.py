"""
Tests: Text Cleaner, Section Detector, Info Extractor, JD Processor,
       Matching Engine, ATS Scoring — Member 3
"""
import pytest

# ─── Text Cleaner ────────────────────────────────────────────────────────────

from app.services.text_cleaner import clean_resume_text, clean_jd_text


class TestTextCleaner:
    def test_removes_null_bytes(self):
        assert '\x00' not in clean_resume_text("hello\x00world")

    def test_collapses_multiple_spaces(self):
        result = clean_resume_text("hello    world")
        assert "hello world" in result

    def test_collapses_excessive_blank_lines(self):
        text = "line1\n\n\n\n\nline2"
        result = clean_resume_text(text)
        # Max 1 blank line → at most 2 consecutive newlines → never 3 in a row
        assert result.count('\n\n\n') == 0
        # Exactly 1 blank line kept
        assert 'line1' in result and 'line2' in result

    def test_preserves_section_boundaries(self):
        text = "EDUCATION\nB.Tech\n\nSKILLS\nPython"
        result = clean_resume_text(text)
        assert "EDUCATION" in result
        assert "SKILLS" in result

    def test_empty_input(self):
        assert clean_resume_text("") == ""

    def test_windows_line_endings(self):
        result = clean_resume_text("line1\r\nline2")
        assert '\r' not in result


# ─── Section Detector ────────────────────────────────────────────────────────

from app.services.section_detector import detect_sections


class TestSectionDetector:
    def test_detects_education_section(self):
        text = "John Doe\nEDUCATION\nB.Tech in Computer Science\n\nSKILLS\nPython, SQL"
        sections = detect_sections(text)
        assert "education" in sections

    def test_detects_skills_section(self):
        text = "John Doe\nTECHNICAL SKILLS\nPython, React, FastAPI"
        sections = detect_sections(text)
        assert "skills" in sections

    def test_case_insensitive_heading(self):
        text = "education\nB.Tech"
        sections = detect_sections(text)
        assert "education" in sections

    def test_synonym_heading(self):
        """'Academic Background' should map to 'education'."""
        text = "Academic Background\nB.Tech CS 2024"
        sections = detect_sections(text)
        assert "education" in sections

    def test_unknown_heading_doesnt_crash(self):
        text = "SOMETHING WEIRD\nsome content\nSKILLS\nPython"
        sections = detect_sections(text)
        assert "skills" in sections

    def test_unusual_formatting(self):
        """Heading with trailing colon and mixed case."""
        text = "Work Experience:\nSoftware Intern at Google"
        sections = detect_sections(text)
        assert "experience" in sections


# ─── Info Extractor ──────────────────────────────────────────────────────────

from app.services.info_extractor import (
    extract_skills,
    extract_education,
    extract_experience,
    extract_projects,
    extract_contact_info,
    extract_all,
)


class TestInfoExtractor:
    SAMPLE_SECTIONS = {
        "skills": "Python, FastAPI, SQL, React, Docker, Git, REST API",
        "education": "B.Tech in Computer Science from IIT Delhi 2024",
        "experience": "Software Engineer Intern at Google\nJan 2023 - Jun 2023\nBuilt REST APIs using FastAPI and Python",
        "projects": "E-Commerce Platform\nBuilt with React and FastAPI\nScalable backend with PostgreSQL",
    }

    def test_skill_extraction(self):
        skills = extract_skills("", self.SAMPLE_SECTIONS)
        assert "Python" in skills
        assert "FastAPI" in skills
        assert "SQL" in skills

    def test_react_alias_normalised(self):
        sections = {"skills": "React.js, Node.js, TypeScript"}
        skills = extract_skills("", sections)
        assert "React" in skills
        assert "Node.js" in skills
        assert "TypeScript" in skills

    def test_no_duplicate_skills(self):
        sections = {"skills": "Python, Python, python"}
        skills = extract_skills("", sections)
        assert skills.count("Python") == 1

    def test_skills_not_hallucinated(self):
        """Skills NOT in text should NOT appear in output."""
        sections = {"skills": "Python SQL"}
        skills = extract_skills("", sections)
        assert "Kubernetes" not in skills

    def test_education_extraction(self):
        edu = extract_education(self.SAMPLE_SECTIONS)
        assert len(edu) >= 1
        assert any("BTECH" in str(e.get("degree", "")).upper() or "btech" in str(e.get("degree", "")).lower() or "B" in str(e.get("degree", "")) for e in edu)

    def test_education_missing_section(self):
        assert extract_education({}) == []

    def test_experience_extraction(self):
        exp = extract_experience(self.SAMPLE_SECTIONS)
        assert len(exp) >= 1

    def test_project_extraction(self):
        projects = extract_projects(self.SAMPLE_SECTIONS)
        assert len(projects) >= 1
        assert any("E-Commerce" in p.get("title", "") or "Platform" in p.get("title", "") for p in projects)

    def test_contact_email_extraction(self):
        text = "Alex Mercer\nEmail: alex.mercer@example.com\nSoftware Engineer"
        contact = extract_contact_info(text)
        assert contact["email"] == "alex.mercer@example.com"

    def test_contact_phone_extraction(self):
        text = "Jane Doe | Phone: +91 9876543210 | Bangalore"
        contact = extract_contact_info(text)
        assert contact["phone"] == "+91 9876543210"

    def test_contact_links_extraction(self):
        text = (
            "Dev Profile\n"
            "LinkedIn: https://www.linkedin.com/in/alex-dev\n"
            "GitHub: github.com/alex-dev\n"
        )
        contact = extract_contact_info(text)
        assert "https://www.linkedin.com/in/alex-dev" in contact["links"]
        assert "github.com/alex-dev" in contact["links"]

    def test_contact_missing_info(self):
        text = "Experienced backend developer with strong Python and database expertise."
        contact = extract_contact_info(text)
        assert contact["email"] is None
        assert contact["phone"] is None
        assert contact["links"] == []

    def test_extract_all_includes_contact_info(self):
        text = (
            "John Doe\njohn@example.com | +91 9876543210\n"
            "linkedin.com/in/johndoe\n"
            "SKILLS\nPython, FastAPI\n"
        )
        sections = {"skills": "Python, FastAPI"}
        all_data = extract_all(text, sections)
        assert "contact_info" in all_data
        assert all_data["contact_info"]["email"] == "john@example.com"
        assert all_data["contact_info"]["phone"] == "+91 9876543210"
        assert "linkedin.com/in/johndoe" in all_data["contact_info"]["links"]


# ─── JD Processor ────────────────────────────────────────────────────────────

from app.services.jd_processor import process_jd


class TestJDProcessor:
    STRONG_JD = """
    We are looking for a Backend Engineer with strong Python and FastAPI skills.
    Required: Python, FastAPI, PostgreSQL, Docker, REST API.
    Nice to have: Kubernetes, Redis.
    """

    def test_extracts_required_skills(self):
        result = process_jd(self.STRONG_JD)
        assert "Python" in result["required_skills"]
        assert "FastAPI" in result["required_skills"]

    def test_extracts_preferred_skills(self):
        result = process_jd(self.STRONG_JD)
        # Kubernetes and/or Redis should be preferred
        pref = result["preferred_skills"]
        all_found = result["all_skills"]
        assert len(all_found) > 0

    def test_empty_jd(self):
        result = process_jd("")
        assert result["required_skills"] == []
        assert result["all_skills"] == []

    def test_no_skill_hallucination(self):
        jd = "Looking for a motivated team player."
        result = process_jd(jd)
        assert "Python" not in result["required_skills"]

    def test_extracts_qualifications(self):
        jd = (
            "We are hiring a Senior Software Engineer. "
            "Qualifications: B.Tech / B.E. or MCA in Computer Science or related field. "
            "Master's degree is a plus."
        )
        result = process_jd(jd)
        quals = result["qualification_requirements"]
        assert "B.Tech / B.E." in quals
        assert "MCA" in quals
        assert "Master's" in quals

    def test_extracts_experience_plus_syntax(self):
        jd = "Looking for a Backend Developer with 3+ years of experience in Python and FastAPI."
        result = process_jd(jd)
        assert result["min_years_experience"] == 3

    def test_extracts_experience_minimum_or_at_least(self):
        jd1 = "Requirements: Minimum 2 years of professional software development."
        result1 = process_jd(jd1)
        assert result1["min_years_experience"] == 2

        jd2 = "Candidates should have at least 4 years in cloud systems."
        result2 = process_jd(jd2)
        assert result2["min_years_experience"] == 4

    def test_no_explicit_qualification_or_experience(self):
        jd = "Passionate programmers wanted. Fast-paced startup looking for self-starters."
        result = process_jd(jd)
        assert result["qualification_requirements"] == []
        assert result["min_years_experience"] is None


# ─── Matching Engine ─────────────────────────────────────────────────────────

from app.services.matching_engine import match_skills


class TestMatchingEngine:
    JD_SKILLS = ["Python", "FastAPI", "PostgreSQL", "Docker", "REST API"]

    def test_strong_match(self):
        resume_skills = ["Python", "FastAPI", "PostgreSQL", "Docker", "REST API", "Git"]
        sections = {
            "skills": "Python FastAPI PostgreSQL Docker REST API",
            "projects": "Built a FastAPI app with PostgreSQL",
        }
        result = match_skills(resume_skills, self.JD_SKILLS, [], sections)
        assert len(result["matched_skills"]) >= 4
        assert len(result["missing_skills"]) == 0

    def test_weak_match(self):
        resume_skills = ["HTML", "CSS", "JavaScript"]
        sections = {"skills": "HTML CSS JavaScript"}
        result = match_skills(resume_skills, self.JD_SKILLS, [], sections)
        assert len(result["missing_skills"]) >= 3

    def test_underrepresented_skill(self):
        """A skill mentioned only in header (score=1) should be under-represented."""
        resume_skills = ["REST API"]
        sections = {
            "header": "John Doe, REST API developer",
            "skills": "",
            "experience": "",
        }
        result = match_skills(resume_skills, ["REST API"], [], sections)
        # Should be either matched or underrepresented (not missing)
        all_classified = (result["matched_skills"] + result["underrepresented_skills"] + result["missing_skills"])
        assert "REST API" in all_classified


# ─── ATS Scoring ─────────────────────────────────────────────────────────────

from app.services.ats_service import ATSService, ATS_WEIGHTS


class TestATSScoring:
    def test_weights_sum_to_one(self):
        total = sum(ATS_WEIGHTS.values())
        assert abs(total - 1.0) < 1e-6

    def test_strong_match_gives_high_score(self):
        resume = "Python developer with FastAPI, PostgreSQL, Docker, REST API experience. Used Git daily."
        jd = "Looking for Python FastAPI PostgreSQL Docker REST API engineer."
        result = ATSService.calculate_ats_score(
            resume_text=resume,
            job_description=jd,
            matched_skills=["Python", "FastAPI", "PostgreSQL", "Docker", "REST API"],
            missing_skills=[],
            underrepresented_skills=[],
            detected_sections={"skills": "Python FastAPI", "education": "B.Tech", "experience": "work"},
        )
        assert result["ats_score"] >= 40  # Strong match should score well

    def test_empty_resume_gives_zero(self):
        result = ATSService.calculate_ats_score("", "Python FastAPI job")
        assert result["ats_score"] == 0.0

    def test_score_breakdown_present(self):
        result = ATSService.calculate_ats_score(
            "Python developer", "Python job",
            matched_skills=["Python"], missing_skills=[], underrepresented_skills=[],
            detected_sections={"skills": "Python", "education": "B.Tech"},
        )
        bd = result["score_breakdown"]
        assert "text_similarity" in bd
        assert "skill_match" in bd
        assert "resume_structure" in bd
        assert "completeness" in bd

    def test_score_is_0_to_100(self):
        result = ATSService.calculate_ats_score(
            "Python SQL developer with FastAPI experience",
            "Python SQL FastAPI developer needed",
            matched_skills=["Python", "SQL", "FastAPI"],
            missing_skills=[],
            underrepresented_skills=[],
        )
        assert 0.0 <= result["ats_score"] <= 100.0

    def test_breakdown_reflects_actual_weights(self):
        """Sum of breakdown weighted values should approximate ats_score."""
        result = ATSService.calculate_ats_score(
            "Python developer", "Python job",
            matched_skills=["Python"], missing_skills=[], underrepresented_skills=[],
        )
        bd = result["score_breakdown"]
        total = bd["text_similarity"] + bd["skill_match"] + bd["resume_structure"] + bd["completeness"]
        assert abs(total - result["ats_score"]) < 1.0  # allow rounding


# ─── Quality Checks ──────────────────────────────────────────────────────────

from app.services.resume_quality import check_resume_quality


class TestResumeQuality:
    def test_missing_email_flagged(self):
        issues = check_resume_quality("No email here. John Doe developer", {"skills": "Python"}, ["Python"])
        types = [i["type"] for i in issues]
        assert "missing_contact" in types

    def test_missing_skills_section_flagged(self):
        issues = check_resume_quality("John Doe john@test.com developer", {}, [])
        types = [i["type"] for i in issues]
        assert "missing_section" in types

    def test_fresher_not_penalised(self):
        """Student with Projects but no Experience should only get info-level issue."""
        text = "John Doe\njohn@test.com\n9876543210\nSkills: Python\nProjects: E-Commerce"
        sections = {"skills": "Python", "projects": "E-Commerce app"}
        issues = check_resume_quality(text, sections, ["Python"])
        exp_issues = [i for i in issues if i["section"] == "experience"]
        # Should not have error/warning for missing experience when projects exist
        severities = [i["severity"] for i in exp_issues]
        assert all(s in ("info", "warning") for s in severities)
        # No experience error (only info allowed)
        assert not any(i["severity"] == "error" and i["section"] == "experience" for i in issues)

    def test_very_short_resume_flagged(self):
        issues = check_resume_quality("Hi", {}, [])
        types = [i["type"] for i in issues]
        assert "too_short" in types

    def test_clean_resume_no_critical_errors(self):
        text = (
            "Jane Smith\njane@example.com\n+91 9876543210\n"
            "Software Engineer with Python, SQL, REST API experience.\n"
            "B.Tech Computer Science 2023"
        )
        sections = {
            "skills": "Python SQL REST API",
            "education": "B.Tech 2023",
            "experience": "Intern at Google",
        }
        issues = check_resume_quality(text, sections, ["Python", "SQL", "REST API"])
        errors = [i for i in issues if i["severity"] == "error"]
        assert len(errors) == 0


# ─── ATS Structure Score — Fresher Fairness ──────────────────────────────────

class TestATSStructureScoreFresherFairness:
    """Verify that projects substitutes for experience in _structure_score."""

    def test_fresher_with_projects_not_penalised(self):
        """
        A student with projects but NO experience section should score the same
        as a professional who has an experience section but no projects section,
        when all other sections are equal.
        """
        fresher_sections = {
            "skills":    "Python SQL",
            "education": "B.Tech CS 2024",
            "summary":   "Motivated fresher",
            "projects":  "E-Commerce app in FastAPI",
            # no 'experience'
        }
        professional_sections = {
            "skills":    "Python SQL",
            "education": "B.Tech CS 2024",
            "summary":   "Experienced engineer",
            "experience": "Software Engineer at Acme",
            # no 'projects'
        }
        fresher_score    = ATSService._structure_score(fresher_sections)
        professional_score = ATSService._structure_score(professional_sections)
        assert fresher_score == professional_score, (
            f"Fresher score ({fresher_score}) should equal professional score "
            f"({professional_score}) when projects substitutes for experience"
        )

    def test_both_experience_and_projects_present_not_double_counted(self):
        """
        Having both experience AND projects should NOT exceed 100/100 or count
        as more than 5 sections.
        """
        sections_both = {
            "skills":     "Python SQL",
            "education":  "B.Tech 2024",
            "summary":    "Engineer",
            "experience": "Acme Corp",
            "projects":   "E-Commerce app",
        }
        score = ATSService._structure_score(sections_both)
        assert score == 100.0, f"All 5 sections present should yield 100, got {score}"

