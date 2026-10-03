"""
Resume Quality Checker — Member 3: Resume Parsing + ATS Scoring
================================================================
Implements ATS-quality checks for a parsed resume.

Checks performed:
    1. Contact information (email)
    2. Phone number (where detectable)
    3. Skills section present
    4. Education section present
    5. Experience and/or Projects present
    6. At least 3 standard sections detected
    7. Sufficient resume text (not suspiciously short)
    8. Skills section is not empty

Severity levels:
    "error"   — likely to cause ATS rejection
    "warning" — reduces ATS score or effectiveness
    "info"    — minor improvement opportunity

Fairness note:
    Students/freshers without work experience are NOT penalised if they
    have Projects section — Projects substitute for Experience.
"""

import re
from typing import Dict, List

# Minimum resume character count before flagging as too short
_MIN_CHARS_WARNING = 150
_MIN_CHARS_ERROR = 50


def check_resume_quality(
    cleaned_text: str,
    sections: Dict[str, str],
    extracted_skills: List[str],
) -> List[Dict]:
    """
    Run all quality checks and return a list of issue dicts.

    Args:
        cleaned_text:    Full normalised resume text.
        sections:        Detected sections (from section_detector).
        extracted_skills:Skills extracted from the resume.

    Returns:
        List of issue dicts:
        [
            {
                "type":     str,  # "missing_section" | "missing_contact" | "too_short" | ...
                "section":  str,  # relevant section name or ""
                "severity": str,  # "error" | "warning" | "info"
                "message":  str,  # human-readable message
            },
            ...
        ]
    """
    issues: list[Dict] = []
    text_len = len(cleaned_text.strip())

    # ------------------------------------------------------------------
    # 1. Suspiciously short resume
    # ------------------------------------------------------------------
    if text_len < _MIN_CHARS_ERROR:
        issues.append({
            "type": "too_short",
            "section": "",
            "severity": "error",
            "message": (
                "Very little text was extracted from the resume. "
                "The document may be corrupted, image-only, or nearly empty."
            ),
        })
    elif text_len < _MIN_CHARS_WARNING:
        issues.append({
            "type": "too_short",
            "section": "",
            "severity": "warning",
            "message": (
                "The resume appears unusually short. "
                "Ensure it contains sufficient content for ATS systems to evaluate."
            ),
        })

    # ------------------------------------------------------------------
    # 2. Email
    # ------------------------------------------------------------------
    email_pattern = re.compile(
        r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}'
    )
    if not email_pattern.search(cleaned_text):
        issues.append({
            "type": "missing_contact",
            "section": "personal_info",
            "severity": "error",
            "message": (
                "No email address detected. "
                "Recruiters and ATS systems expect a valid contact email."
            ),
        })

    # ------------------------------------------------------------------
    # 3. Phone (optional — info level only)
    # ------------------------------------------------------------------
    phone_pattern = re.compile(r'[\+\d][\d\s\-\(\)]{7,15}\d')
    if not phone_pattern.search(cleaned_text):
        issues.append({
            "type": "missing_contact",
            "section": "personal_info",
            "severity": "info",
            "message": "Phone number not detected. Consider adding a contact number.",
        })

    # ------------------------------------------------------------------
    # 4. Skills section
    # ------------------------------------------------------------------
    if "skills" not in sections:
        issues.append({
            "type": "missing_section",
            "section": "skills",
            "severity": "warning",
            "message": (
                "Skills section was not detected. "
                "ATS systems heavily rely on a labelled Skills section."
            ),
        })
    elif not extracted_skills:
        issues.append({
            "type": "empty_section",
            "section": "skills",
            "severity": "warning",
            "message": (
                "A Skills section was detected but no recognisable skills "
                "could be extracted from it."
            ),
        })

    # ------------------------------------------------------------------
    # 5. Education section
    # ------------------------------------------------------------------
    if "education" not in sections:
        issues.append({
            "type": "missing_section",
            "section": "education",
            "severity": "warning",
            "message": "Education section was not detected.",
        })

    # ------------------------------------------------------------------
    # 6. Experience and/or Projects
    # (Students without work experience are fine if they have Projects)
    # ------------------------------------------------------------------
    has_experience = "experience" in sections
    has_projects   = "projects" in sections

    if not has_experience and not has_projects:
        issues.append({
            "type": "missing_section",
            "section": "experience",
            "severity": "warning",
            "message": (
                "Neither Work Experience nor Projects section was detected. "
                "Freshers should include a Projects section to demonstrate practical skills."
            ),
        })
    elif not has_experience and has_projects:
        # Students/freshers — info only, no penalty
        issues.append({
            "type": "info",
            "section": "experience",
            "severity": "info",
            "message": (
                "Work Experience section not found. "
                "Projects section detected — this is appropriate for freshers/students."
            ),
        })

    # ------------------------------------------------------------------
    # 7. Too few sections overall
    # ------------------------------------------------------------------
    section_count = len([s for s in sections if s != "header" and s != "other"])
    if section_count < 2:
        issues.append({
            "type": "poor_structure",
            "section": "",
            "severity": "warning",
            "message": (
                f"Only {section_count} standard section(s) detected. "
                "ATS systems parse well-structured resumes with clearly labelled sections."
            ),
        })

    return issues

