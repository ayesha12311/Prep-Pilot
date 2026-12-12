"""
Tests for Skill Gap Analysis — Phase 1 & Phase 2
=================================================
Covers all 10 mandatory test scenarios:
1. All required skills matched (100% coverage)
2. Partially matched JD
3. Missing skills identified with priorities (High / Medium / Low)
4. Underrepresented skills identified (evidence score == 1)
5. Deterministic priority calculation
6. Overall skill coverage calculation formula
7. Empty JD / insufficient JD handling
8. Resume with no detected skills
9. Resume containing all required skills
10. Resume Analysis API pipeline integration & backward compatibility
"""

import io
import pytest
from app.services.skillgap_service import (
    SkillGapService,
    calculate_priority,
    calculate_skill_coverage,
    get_skill_category,
)
from app.services.matching_engine import match_skills
from app.services.jd_processor import process_jd


# ---------------------------------------------------------------------------
# Test 1: All required skills matched (100% coverage)
# ---------------------------------------------------------------------------
def test_all_required_skills_matched():
    jd = "Required: Python, SQL, Docker. We need solid engineers."
    parsed_skills = ["Python", "SQL", "Docker", "Git"]
    sections = {
        "skills": "Python, SQL, Docker, Git",
        "experience": "Developed services in Python and SQL using Docker containers.",
        "projects": "Created Python analytics tool with SQL database.",
    }

    result = SkillGapService.analyze_gap(parsed_skills, jd, sections)

    assert set(result["matched_skills"]) >= {"Python", "SQL", "Docker"}
    assert len(result["missing_skills"]) == 0
    assert result["skill_coverage"]["overall_percentage"] == 100.0
    assert result["skill_coverage"]["total_required"] == 3
    assert result["skill_coverage"]["matched_count"] == 3
    # Check suggestion encourages impact quantification, not adding skills
    assert any("strong alignment" in s.lower() or "quantify" in s.lower() for s in result["suggestions"])


# ---------------------------------------------------------------------------
# Test 2: Partially matched JD
# ---------------------------------------------------------------------------
def test_partially_matched_jd():
    jd = "Required: Python, React, AWS, Docker."
    parsed_skills = ["Python", "React"]
    sections = {
        "skills": "Python, React",
        "experience": "Frontend development in React and backend in Python.",
    }

    result = SkillGapService.analyze_gap(parsed_skills, jd, sections)

    assert "Python" in result["matched_skills"]
    assert "React" in result["matched_skills"]
    assert "AWS" in result["missing_skills"]
    assert "Docker" in result["missing_skills"]
    assert result["skill_coverage"]["total_required"] == 4
    assert result["skill_coverage"]["matched_count"] == 2
    assert result["skill_coverage"]["overall_percentage"] == 50.0


# ---------------------------------------------------------------------------
# Test 3: Missing skills with priority (High / Medium / Low)
# ---------------------------------------------------------------------------
def test_missing_skills_with_priority():
    jd = (
        "Required: Python, Kubernetes, Kubernetes, Kafka.\n"
        "Preferred: GraphQL."
    )
    parsed_skills = ["Python"]
    sections = {"skills": "Python"}

    result = SkillGapService.analyze_gap(parsed_skills, jd, sections)

    missing_details = {item["skill"]: item for item in result["missing_details"]}

    # Kubernetes appears twice in JD -> High priority
    assert "Kubernetes" in missing_details
    assert missing_details["Kubernetes"]["priority"] == "High"

    # GraphQL is in preferred -> Low priority
    assert "GraphQL" in missing_details
    assert missing_details["GraphQL"]["priority"] == "Low"

    # Kafka is required -> Medium or High
    assert "Kafka" in missing_details
    assert missing_details["Kafka"]["priority"] in ("High", "Medium")


# ---------------------------------------------------------------------------
# Test 4: Underrepresented skills (evidence score == 1)
# ---------------------------------------------------------------------------
def test_underrepresented_skills_detected():
    jd = "Required: Python, Redis."
    parsed_skills = ["Python"]
    # Redis appears only in header/other text (not in skills, experience, or projects)
    sections = {
        "skills": "Python",
        "experience": "Developed web applications using Python.",
        "header": "Redis fan and open source enthusiast.",
    }

    result = SkillGapService.analyze_gap(parsed_skills, jd, sections)

    assert "Redis" in result["underrepresented_skills"]
    needs_imp = [item["skill"] for item in result["needs_improvement"]]
    assert "Redis" in needs_imp

    # Coverage should credit underrepresented at 0.5:
    # (1 matched + 0.5 * 1 underrepresented) / 2 = 1.5 / 2 = 75.0%
    assert result["skill_coverage"]["overall_percentage"] == 75.0


# ---------------------------------------------------------------------------
# Test 5: Deterministic priority calculation helper
# ---------------------------------------------------------------------------
def test_priority_calculation_helper():
    # Preferred skills are always Low
    assert calculate_priority("Figma", is_required=False, jd_text="Figma nice to have", required_skills=["Java"]) == "Low"

    # Frequent required skill (>= 2 occurrences) is High
    jd_repeated = "We require Python. The candidate must write clean Python code."
    assert calculate_priority("Python", is_required=True, jd_text=jd_repeated, required_skills=["Python", "Java", "C++", "SQL"]) == "High"

    # Core required skill in small required list is High
    jd_single = "We need SQL and Java."
    assert calculate_priority("SQL", is_required=True, jd_text=jd_single, required_skills=["SQL", "Java"]) == "High"


# ---------------------------------------------------------------------------
# Test 6: Overall skill coverage calculation
# ---------------------------------------------------------------------------
def test_overall_skill_coverage_calculation():
    # Formula: (matched + 0.5 * underrep) / total_required * 100
    assert calculate_skill_coverage(matched_count=4, underrepresented_count=0, total_required=4) == 100.0
    assert calculate_skill_coverage(matched_count=0, underrepresented_count=0, total_required=4) == 0.0
    assert calculate_skill_coverage(matched_count=2, underrepresented_count=1, total_required=4) == 62.5
    assert calculate_skill_coverage(matched_count=1, underrepresented_count=2, total_required=5) == 40.0


# ---------------------------------------------------------------------------
# Test 7: Empty JD / insufficient JD handling
# ---------------------------------------------------------------------------
def test_empty_or_insufficient_jd():
    parsed_skills = ["Python", "SQL"]
    sections = {"skills": "Python, SQL"}

    # Empty JD string
    result = SkillGapService.analyze_gap(parsed_skills, "", sections)
    assert result["skill_coverage"]["total_required"] == 0
    assert result["missing_skills"] == []
    # If no required skills, coverage is 0.0
    assert result["skill_coverage"]["overall_percentage"] == 0.0

    # Whitespace JD string
    result_ws = SkillGapService.analyze_gap(parsed_skills, "   \n\t  ", sections)
    assert result_ws["skill_coverage"]["total_required"] == 0
    assert result_ws["missing_skills"] == []
    assert result_ws["skill_coverage"]["overall_percentage"] == 0.0


# ---------------------------------------------------------------------------
# Test 8: Resume with no detected skills
# ---------------------------------------------------------------------------
def test_resume_with_no_detected_skills():
    jd = "Required: Python, React, SQL."
    parsed_skills = []
    sections = {"summary": "Experienced enthusiast."}

    result = SkillGapService.analyze_gap(parsed_skills, jd, sections)

    assert result["matched_skills"] == []
    assert set(result["missing_skills"]) == {"Python", "React", "SQL"}
    assert result["skill_coverage"]["overall_percentage"] == 0.0
    assert result["skill_coverage"]["matched_count"] == 0
    assert result["skill_coverage"]["missing_count"] == 3


# ---------------------------------------------------------------------------
# Test 9: Resume containing all required skills plus extra
# ---------------------------------------------------------------------------
def test_resume_containing_all_required_skills_plus_extra():
    jd = "Required: Java, SQL."
    parsed_skills = ["Java", "SQL", "Python", "Docker", "AWS", "Kubernetes"]
    sections = {
        "skills": "Java, SQL, Python, Docker, AWS, Kubernetes",
        "experience": "Led Java development using SQL databases.",
    }

    result = SkillGapService.analyze_gap(parsed_skills, jd, sections)

    assert "Java" in result["matched_skills"]
    assert "SQL" in result["matched_skills"]
    assert len(result["missing_skills"]) == 0
    assert result["skill_coverage"]["overall_percentage"] == 100.0
    # Category breakdown includes Languages and Databases with 100%
    assert result["category_breakdown"]["Languages"]["coverage_percentage"] == 100.0
    assert result["category_breakdown"]["Databases"]["coverage_percentage"] == 100.0


# ---------------------------------------------------------------------------
# Test 10: End-to-end Resume Analysis API integration & backward compatibility
# ---------------------------------------------------------------------------
def test_resume_analysis_api_e2e_skillgap(client):
    """Confirm the POST /resume/analyze/{session_id} returns enriched skill_gaps structure."""
    client.use_session(55)
    pdf_text = (
        "John Developer\njohn@example.com\n"
        "Skills: Python, SQL, Git\n"
        "Experience:\n"
        "Software Engineer at Acme Corp (2022-2024)\n"
        "- Built Python microservices and wrote SQL queries.\n"
        "Education:\n"
        "B.Tech in Computer Science, 2022"
    )
    import fitz
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 100), pdf_text)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    pdf_bytes = buf.getvalue()

    # Set up profile with session_id 55
    client.post(
        "/api/v1/profile/setup",
        data={
            "session_id": 55,
            "target_role": "Backend Engineer",
            "job_description": "Required: Python, SQL, Docker. Preferred: Redis.",
        },
        files={"file": ("john.pdf", pdf_bytes, "application/pdf")},
    )

    # Trigger analysis
    resp = client.post("/api/v1/resume/analyze/55")
    assert resp.status_code == 200
    data = resp.json()

    # Verify skill_gaps in response
    gaps = data.get("skill_gaps", {})
    assert "matched" in gaps
    assert "missing" in gaps
    assert "underrepresented" in gaps

    # Verify new Phase 1 fields exist
    assert "skill_coverage" in gaps
    assert "overall_percentage" in gaps["skill_coverage"]
    assert "missing_details" in gaps
    assert "category_breakdown" in gaps

    # Verify matched skills
    assert "Python" in gaps["matched"]
    assert "SQL" in gaps["matched"]
    assert "Docker" in gaps["missing"]

    # Verify suggestions exist and contain ethical guidance
    assert len(data.get("suggestions", [])) > 0
    assert any("if you have relevant experience" in s.lower() or "if you have" in s.lower() or "strong alignment" in s.lower() for s in data["suggestions"])
