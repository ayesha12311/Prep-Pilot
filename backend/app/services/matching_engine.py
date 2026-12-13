"""Partition all JD skills and flag matches with only weak evidence."""
from typing import Dict, List
from app.services.info_extractor import extract_skills


def match_skills(
    resume_skills: List[str],
    jd_required_skills: List[str],
    jd_preferred_skills: List[str],
    sections: Dict[str, str],
) -> Dict:
    found = set(resume_skills)
    strong = set()
    mentioned = set()
    for section, text in sections.items():
        skills = extract_skills(text, {})
        mentioned.update(skills)
        if section in ("skills", "projects", "experience"):
            strong.update(skills)
    found.update(mentioned)

    # Database experience implies SQL, but a SQL mention cannot imply a specific engine.
    for skills in (found, mentioned, strong):
        if skills.intersection({"MySQL", "SQLite", "PostgreSQL"}):
            skills.add("SQL")

    preferred = set(jd_preferred_skills)
    targets = set(jd_required_skills) | preferred
    matched = targets & found
    return {
        "matched_skills": sorted(matched),
        "missing_skills": sorted(targets - found),
        "underrepresented_skills": sorted(
            (matched & mentioned) - strong
        ),
        "preferred_matched": sorted(preferred & found),
        "preferred_missing": sorted(preferred - found),
    }
