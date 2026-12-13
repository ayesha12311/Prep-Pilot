"""Summarise the strongest resume evidence and the largest weighted score gap."""
import re
from textwrap import shorten

from app.services.ats_service import ATS_WEIGHTS
from app.services.info_extractor import extract_skills


def _evidence(extracted, matched, required):
    candidates = []
    for entry in extracted["experience"] + extracted["projects"]:
        title = entry.get("role") or entry.get("title")
        for line in entry.get("bullets", []):
            skills = set(extract_skills(line, {})) & matched
            if skills:
                rank = (len(required & skills), len(skills), bool(re.search(r"\d", line)))
                candidates.append((rank, title, line))
    if candidates:
        _, title, line = max(candidates, key=lambda item: item[0])
        excerpt = line.split(" (", 1)[0].rstrip(".,")
        return f'{shorten(title or "Resume", 35, placeholder="...")}: "{shorten(excerpt, 64, placeholder="...")}"'
    if matched:
        direct = matched.intersection(extracted["skills"])
        if direct:
            skill = sorted(direct, key=lambda name: (name not in required, name))[0]
            return f"The resume mentions {skill}, a match for this role."
        engines = sorted(set(extracted["skills"]) & {"SQLite", "MySQL", "PostgreSQL"})
        if engines and "SQL" in matched:
            return f"{engines[0]} provides evidence for the role's SQL requirement."
    return None


def build_recommendation(extracted, jd, gaps, breakdown):
    matched = set(gaps["matched_skills"])
    required = set(jd.get("explicit_required", []))
    strength = _evidence(extracted, matched, required)
    if not strength:
        if not jd["all_skills"]:
            strength = "The posting provides no recognised skills to compare."
        elif breakdown["completeness"] == 8:
            strength = "The resume earns all 8 completeness points, but no role skills matched."
        else:
            strength = "No direct skill match could be established from the resume."

    losses = {key: round(weight * 100 - breakdown[key], 1) for key, weight in ATS_WEIGHTS.items()}
    biggest = max(losses, key=losses.get)
    if not jd["all_skills"]:
        gap = "Without specific role skills, the match score has little context."
        first = "Check that the job description includes the full requirements."
    elif not losses[biggest]:
        gap = "No scored gap stands out for this job description."
        first = "Review the extracted details for accuracy before applying."
    elif biggest == "skill_match":
        missing_required = required - matched
        categories = gaps["category_breakdown"]
        uncovered = [key for key, data in categories.items()
                     if data["matched"] == 0 and key != "Technical Skills"
                     and set(data["skills"]) - set(jd["preferred_skills"])]
        area = max(sorted(uncovered), key=lambda key: categories[key]["missing"], default=None)
        if missing_required:
            gap = (f"Only {len(required & matched)} of {len(required)} required skills are visible, "
                   "so the resume may miss a screening criterion.")
        elif area:
            count = categories[area]["missing"]
            gap = (f"No {area.lower()} match. This area accounts for "
                   f"{count} of the {len(jd['all_skills'])} skills in the posting.")
        elif set(gaps["missing_skills"]) <= set(jd["preferred_skills"]):
            gap = "Only preferred skills are missing, so the gap affects the optional criteria."
        else:
            gap = (f"The resume covers {len(matched)} of {len(jd['all_skills'])} role skills. "
                   f"This costs {losses[biggest]:g} of the 60 skill points.")
        if missing_required:
            first = "Check each must-have against your work history before applying."
        elif area:
            first = f"Check past projects for a concrete example of {area.lower()} work."
        else:
            first = "Compare your project outcomes with the main duties in the posting."
    elif biggest == "text_similarity":
        gap = (f"Text relevance is {breakdown[biggest]:g}/20. The wording differs "
               "from the job description.")
        first = "Compare your opening paragraph with the duties in the posting."
    elif biggest == "resume_structure":
        gap = "Missing section headings make evidence for this role harder to locate."
        first = "Compare the extracted entries below with the original document."
    else:
        gap = "Incomplete resume details may make it harder to assess or contact you."
        first = "Review the failed checks against the original file."
    return {"strength": strength, "gap": gap, "first": first}
