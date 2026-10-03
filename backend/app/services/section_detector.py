"""
Section Detector — Member 3: Resume Parsing + ATS Scoring
==========================================================
Rule-based section detector that splits a cleaned resume into labelled
sections without requiring any ML model.

Recognises common resume section headings including variations in:
- case  ("EDUCATION" / "Education" / "education")
- synonyms ("Work Experience" / "Professional Experience" / "Employment")
- common Indian/student resume headings ("Academic Background", etc.)

Returns a dict mapping canonical section names to their text content.
Unknown/unlabelled text before the first heading is stored under "header".
"""

import re
from typing import Dict

# ---------------------------------------------------------------------------
# Canonical section names and their recognised heading variants
# (all stored lowercase for matching; the key is the canonical name)
# ---------------------------------------------------------------------------
SECTION_ALIASES: Dict[str, list[str]] = {
    "personal_info": [
        "personal information", "personal details", "contact", "contact information",
        "contact details", "about me", "profile", "bio",
    ],
    "summary": [
        "summary", "objective", "career objective", "professional summary",
        "career summary", "professional profile", "profile summary",
        "about", "introduction", "personal statement",
    ],
    "education": [
        "education", "educational background", "academic background",
        "academic qualifications", "educational qualifications",
        "academic details", "educational details", "academics", "qualification",
        "qualifications",
    ],
    "skills": [
        "skills", "technical skills", "core competencies", "competencies",
        "key skills", "skill set", "skills & technologies", "technologies",
        "tools", "tools & technologies", "programming languages",
        "languages & technologies", "expertise",
    ],
    "experience": [
        "experience", "work experience", "professional experience",
        "employment history", "employment", "work history",
        "professional background", "career history", "internships",
        "internship experience", "industrial experience", "job experience",
    ],
    "projects": [
        "projects", "personal projects", "academic projects",
        "project work", "key projects", "notable projects",
        "significant projects", "project experience", "capstone",
    ],
    "certifications": [
        "certifications", "certification", "certificates", "certificate",
        "professional certifications", "professional certificates",
        "online courses", "courses", "training", "licenses",
        "moocs", "achievements & certifications",
    ],
    "achievements": [
        "achievements", "accomplishments", "awards", "honors", "honours",
        "recognition", "awards & achievements", "achievements & awards",
        "extra-curricular achievements",
    ],
    "publications": [
        "publications", "research", "research papers", "papers",
        "articles", "conference papers",
    ],
    "languages": [
        "languages", "language proficiency", "spoken languages",
    ],
    "interests": [
        "interests", "hobbies", "hobbies & interests", "extracurricular",
        "extra-curricular", "extracurricular activities", "activities",
        "volunteer", "volunteering",
    ],
    "references": [
        "references", "reference",
    ],
}

# Build a flat lookup: lowercase_alias → canonical_name
_ALIAS_TO_CANONICAL: Dict[str, str] = {}
for _canonical, _aliases in SECTION_ALIASES.items():
    for _alias in _aliases:
        _ALIAS_TO_CANONICAL[_alias.lower()] = _canonical

# A heading line is a short line (≤ 60 chars) that:
#   1. matches a known alias exactly (after stripping punctuation/whitespace), OR
#   2. looks like an ALL-CAPS heading with possible trailing punctuation
_HEADING_MAX_CHARS = 60
_ALL_CAPS_PATTERN = re.compile(r'^[A-Z][A-Z\s&/\-]{2,}$')

# Punctuation to strip when normalising a potential heading
_STRIP_PUNCT = re.compile(r'[:\-_•●▪▸►\*]+$')


def _normalise_heading(line: str) -> str:
    """Strip trailing punctuation and excess whitespace, return lowercase."""
    line = _STRIP_PUNCT.sub('', line.strip())
    return line.strip().lower()


def _is_section_heading(line: str) -> tuple[bool, str]:
    """
    Determine whether `line` is a section heading.

    Returns:
        (True, canonical_name) if it is a known heading.
        (False, "") otherwise.
    """
    stripped = line.strip()
    if not stripped or len(stripped) > _HEADING_MAX_CHARS:
        return False, ""

    normalised = _normalise_heading(stripped)

    # Direct alias match
    if normalised in _ALIAS_TO_CANONICAL:
        return True, _ALIAS_TO_CANONICAL[normalised]

    # Try without common suffixes/prefixes: "my skills" → "skills"
    for alias, canonical in _ALIAS_TO_CANONICAL.items():
        if normalised == alias or normalised.endswith(alias) or normalised.startswith(alias):
            if len(normalised) - len(alias) <= 4:  # allow small prefix/suffix
                return True, canonical

    return False, ""


def detect_sections(cleaned_text: str) -> Dict[str, str]:
    """
    Split cleaned resume text into labelled sections.

    Args:
        cleaned_text: Normalised resume text (from text_cleaner).

    Returns:
        Dict mapping canonical section name → section text.
        Unlabelled text before the first heading is stored under "header".
        Unknown sections are stored under "other" (appended).
    """
    lines = cleaned_text.split('\n')

    sections: Dict[str, list[str]] = {"header": []}
    section_order: list[str] = ["header"]
    current_section = "header"

    for line in lines:
        is_heading, canonical = _is_section_heading(line)
        if is_heading:
            # Start a new section
            if canonical not in sections:
                sections[canonical] = []
                section_order.append(canonical)
            current_section = canonical
        else:
            if current_section not in sections:
                sections[current_section] = []
            sections[current_section].append(line)

    # Convert lists → joined strings, drop empty sections
    result: Dict[str, str] = {}
    for sec in section_order:
        text = '\n'.join(sections.get(sec, [])).strip()
        if text:
            result[sec] = text

    return result

