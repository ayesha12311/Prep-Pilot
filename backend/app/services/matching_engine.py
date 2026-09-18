"""
Matching Engine — Member 3: Resume Parsing + ATS Scoring
=========================================================
Compares resume-extracted skills against JD-extracted requirements
and classifies each JD skill as:

    PRESENT (matched)
        Skill clearly appears in the resume with reasonable evidence.

    MISSING
        A JD-required skill is not found at all in the resume.

    UNDER-REPRESENTED
        The skill appears in the resume but only weakly — e.g. mentioned
        briefly with no supporting project/experience evidence.

Classification logic is deterministic and testable (no LLM/randomness).

Evidence scoring:
    +3  if skill appears in the resume skills section
    +2  if skill appears in experience section
    +2  if skill appears in projects section
    +1  if skill appears elsewhere in the resume

An UNDER-REPRESENTED skill has evidence_score == 1 (appears in text but
outside skills/experience/projects, suggesting passive mention only).

A PRESENT skill has evidence_score >= 2.

All matching is done against canonical (normalised) skill names so
"React" and "React.js" are treated identically.
"""

from typing import Dict, List
from app.services.section_detector import detect_sections


# Minimum evidence score to classify a skill as PRESENT (not under-represented)
_PRESENT_THRESHOLD = 2


def _skill_in_text(skill_canonical: str, text: str) -> bool:
    """Case-insensitive whole-word check for a canonical skill name in text."""
    import re
    escaped = re.escape(skill_canonical)
    pattern = re.compile(r'\b' + escaped + r'\b', re.IGNORECASE)
    return bool(pattern.search(text))


def _compute_evidence_score(skill: str, sections: Dict[str, str]) -> int:
    """
    Score the strength of evidence for `skill` in the resume sections.

    Returns:
        0 — not found anywhere
        1 — found only in header/summary/other (weak evidence)
        2+ — found in skills and/or experience/projects (strong evidence)
    """
    score = 0

    skills_text = sections.get("skills", "")
    experience_text = sections.get("experience", "")
    projects_text = sections.get("projects", "")
    other_texts = [
        v for k, v in sections.items()
        if k not in ("skills", "experience", "projects")
    ]

    if _skill_in_text(skill, skills_text):
        score += 3
    if _skill_in_text(skill, experience_text):
        score += 2
    if _skill_in_text(skill, projects_text):
        score += 2
    for txt in other_texts:
        if _skill_in_text(skill, txt):
            score += 1
            break  # count once for other sections

    return score


def match_skills(
    resume_skills: List[str],
    jd_required_skills: List[str],
    jd_preferred_skills: List[str],
    sections: Dict[str, str],
) -> Dict:
    """
    Classify JD skills as matched / missing / under-represented.

    Args:
        resume_skills:       Normalised skills extracted from the resume.
        jd_required_skills:  Required skills from JD processing.
        jd_preferred_skills: Preferred/bonus skills from JD processing.
        sections:            Detected sections dict (for evidence scoring).

    Returns:
        {
            "matched_skills":          List[str],
            "missing_skills":          List[str],
            "underrepresented_skills": List[str],
            "preferred_matched":       List[str],
            "preferred_missing":       List[str],
        }
    """
    resume_set = set(resume_skills)

    matched: list[str] = []
    missing: list[str] = []
    underrepresented: list[str] = []

    for skill in jd_required_skills:
        if skill not in resume_set:
            # Double-check via evidence scan (catches skills in text but not in
            # the extracted list, e.g. mentioned inline in a project description)
            evidence = _compute_evidence_score(skill, sections)
            if evidence == 0:
                missing.append(skill)
            elif evidence == 1:
                underrepresented.append(skill)
            else:
                matched.append(skill)
        else:
            # Skill is in the extracted list — still check evidence for strength
            evidence = _compute_evidence_score(skill, sections)
            if evidence == 1:
                underrepresented.append(skill)
            else:
                matched.append(skill)

    # Preferred skills
    pref_matched: list[str] = []
    pref_missing: list[str] = []
    for skill in jd_preferred_skills:
        if skill in resume_set:
            pref_matched.append(skill)
        else:
            evidence = _compute_evidence_score(skill, sections)
            if evidence > 0:
                pref_matched.append(skill)
            else:
                pref_missing.append(skill)

    return {
        "matched_skills":          sorted(matched),
        "missing_skills":          sorted(missing),
        "underrepresented_skills": sorted(underrepresented),
        "preferred_matched":       sorted(pref_matched),
        "preferred_missing":       sorted(pref_missing),
    }

