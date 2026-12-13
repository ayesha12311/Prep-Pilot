"""
JD Processor — Member 3: Resume Parsing + ATS Scoring
=======================================================
Processes a raw Job Description text to extract:
    - Required skills
    - Preferred / bonus skills (where distinguishable)
    - Important keywords / phrases

Design:
    - Uses the same SKILL_NORMALIZATION map as info_extractor.py to ensure
      consistent skill naming between resume and JD.
    - Separates required vs preferred based on JD language signals
      ("must have", "required" vs "nice to have", "preferred", "plus").
    - Does not hallucinate skills not present in JD text.
    - Unlabelled skills count toward coverage without an inferred priority.
"""

import re
from typing import Dict, List, Optional, Union

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

from app.services.info_extractor import extract_skills
from app.services.text_cleaner import clean_jd_text

STOP_WORDS = ENGLISH_STOP_WORDS.union(
    "seeking ideal candidate candidates looking role team join applicant applicants hiring "
    "required preferred company position opportunity responsibilities qualifications".split()
)

# ---------------------------------------------------------------------------
# Signal phrases that indicate a REQUIRED skill
# ---------------------------------------------------------------------------
_REQUIRED_SIGNALS = re.compile(
    r'\b(required|must have|must-have|mandatory|essential|minimum|'
    r'core requirement|necessary|expected|we need|we require|'
    r'candidates should have|you should have|you must have)\b',
    re.IGNORECASE,
)

# ---------------------------------------------------------------------------
# Signal phrases that indicate a PREFERRED / BONUS skill
# ---------------------------------------------------------------------------
_PREFERRED_SIGNALS = re.compile(
    r'\b(preferred|nice to have|nice-to-have|bonus|plus|advantage|'
    r'good to have|good-to-have|desirable|optional|'
    r'experience with is a plus|added advantage)\b',
    re.IGNORECASE,
)


def _split_jd_into_blocks(cleaned_jd: str) -> Dict[str, str]:
    """
    Split JD text into a 'required' block and a 'preferred' block where
    possible.  Returns {"required": ..., "preferred": ..., "general": ...}.
    """
    lines = re.split(r'\n|;|(?<=\.)\s+', cleaned_jd)
    required_lines = []
    preferred_lines = []
    general_lines = []
    current_bucket = "general"

    for line in lines:
        bucket = current_bucket
        if _REQUIRED_SIGNALS.search(line):
            current_bucket = "required"
        elif _PREFERRED_SIGNALS.search(line):
            current_bucket = "preferred"

        if current_bucket == "required":
            required_lines.append(line)
        elif current_bucket == "preferred":
            preferred_lines.append(line)
        else:
            general_lines.append(line)
        if _extract_skills_from_text(line) and ":" not in line:
            current_bucket = bucket

    return {
        "required": '\n'.join(required_lines),
        "preferred": '\n'.join(preferred_lines),
        "general": '\n'.join(general_lines),
    }


def _extract_skills_from_text(text: str) -> List[str]:
    """
    Extract and normalise skills from a text block.
    Returns deduplicated list of canonical skill names.
    """
    return extract_skills(text, {})


def _extract_keywords(cleaned_jd: str) -> List[str]:
    """
    Extract important non-skill keywords/phrases from the JD.
    These are used for TF-IDF matching context and not skill classification.
    """
    # Keep nouns and technical phrases longer than 3 chars that aren't stopwords
    _STOPWORDS = {
        "the", "and", "for", "with", "that", "this", "from", "have", "will",
        "are", "our", "you", "your", "they", "their", "its", "not", "but",
        "can", "may", "also", "any", "all", "such", "each", "both",
        "work", "able", "good", "strong", "team", "role", "join", "lead",
    }
    tokens = re.findall(r'\b[a-zA-Z][a-zA-Z\-\.]{2,}\b', cleaned_jd)
    seen: set[str] = set()
    keywords = []
    for tok in tokens:
        low = tok.lower()
        if low not in STOP_WORDS and low not in _STOPWORDS and low not in seen:
            seen.add(low)
            keywords.append(tok)
    return keywords[:40]  # cap at 40 to avoid noise


# ---------------------------------------------------------------------------
# Educational Qualification Patterns
# ---------------------------------------------------------------------------
_QUALIFICATION_PATTERNS = [
    (re.compile(r'\b(?:b\.?tech(?:\.?|nology)?|b\.?e\.?|bachelor(?:\'s)?\s+(?:of\s+)?(?:technology|engineering))\b', re.IGNORECASE), "B.Tech / B.E."),
    (re.compile(r'\b(?:m\.?tech(?:\.?|nology)?|m\.?e\.?|master(?:\'s)?\s+(?:of\s+)?(?:technology|engineering))\b', re.IGNORECASE), "M.Tech / M.E."),
    (re.compile(r'\b(?:mca|master(?:\'s)?\s+(?:of\s+)?computer\s+applications?)\b', re.IGNORECASE), "MCA"),
    (re.compile(r'\b(?:bca|bachelor(?:\'s)?\s+(?:of\s+)?computer\s+applications?)\b', re.IGNORECASE), "BCA"),
    (re.compile(r'\b(?:b\.?sc\.?|bachelor(?:\'s)?\s+(?:of\s+)?science)\b', re.IGNORECASE), "B.Sc"),
    (re.compile(r'\b(?:m\.?sc\.?|master(?:\'s)?\s+(?:of\s+)?science)\b', re.IGNORECASE), "M.Sc"),
    (re.compile(r'\b(?:mba|master(?:\'s)?\s+(?:of\s+)?business\s+administration)\b', re.IGNORECASE), "MBA"),
    (re.compile(r'\b(?:ph\.?d\.?|doctorate|doctoral)\b', re.IGNORECASE), "Ph.D"),
    (re.compile(r'\b(?:bachelor(?:\'s)?(?:\s+degree)?)\b', re.IGNORECASE), "Bachelor's"),
    (re.compile(r'\b(?:master(?:\'s)?(?:\s+degree)?)\b', re.IGNORECASE), "Master's"),
    (re.compile(r'\b(?:diploma)\b', re.IGNORECASE), "Diploma"),
]


def _extract_qualifications(text: str) -> List[str]:
    """
    Extract educational qualification requirements from JD text.
    Returns list of canonical degree names (e.g. ['B.Tech / B.E.', "Master's"]).
    """
    found: List[str] = []
    seen: set[str] = set()
    for pattern, name in _QUALIFICATION_PATTERNS:
        if pattern.search(text) and name not in seen:
            seen.add(name)
            found.append(name)
    return found


# ---------------------------------------------------------------------------
# Minimum Experience Patterns
# ---------------------------------------------------------------------------
_EXP_PATTERNS = [
    # "minimum [of] 2 years", "at least 3 years", "minimum 2+ years"
    re.compile(r'\b(?:minimum(?:\s+of)?|at\s+least)\s+(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b', re.IGNORECASE),
    # "experience: 3 years", "experience - 3+ years"
    re.compile(r'\bexperience(?:\s+required)?\s*[:\-]\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b', re.IGNORECASE),
    # "3+ years of experience", "3+ years experience", "3+ years"
    re.compile(r'\b(\d+(?:\.\d+)?)\s*\+\s*(?:years?|yrs?)(?:\s+(?:of\s+)?experience)?\b', re.IGNORECASE),
    # "3 to 5 years [of] experience", "3-5 years [of] experience"
    re.compile(r'\b(\d+(?:\.\d+)?)\s*(?:-|to|–|—)\s*\d+(?:\.\d+)?\s*(?:years?|yrs?)(?:\s+(?:of\s+)?experience)?\b', re.IGNORECASE),
    # "3 years of experience", "3 years experience", "3 years professional experience"
    re.compile(r'\b(\d+(?:\.\d+)?)\s*(?:years?|yrs?)(?:\s+of|\s+in|\s+professional|\s+relevant)?\s+experience\b', re.IGNORECASE),
]


def _extract_min_experience(text: str) -> Optional[Union[int, float]]:
    """
    Extract minimum years of experience required from JD text.
    Returns numeric value (e.g. 2, 3.5) or None if not detected.
    """
    for pattern in _EXP_PATTERNS:
        match = pattern.search(text)
        if match:
            try:
                val = float(match.group(1))
                return int(val) if val.is_integer() else val
            except (ValueError, IndexError):
                continue
    return None


def process_jd(raw_jd: str) -> Dict:
    """
    Full JD processing pipeline.

    Args:
        raw_jd: Raw job description text (from CandidateProfile.job_description).

    Returns:
        {
            "required_skills":             List[str],  — skills marked/inferred as required
            "preferred_skills":            List[str],  — skills marked as preferred/nice-to-have
            "all_skills":                  List[str],  — union of required + preferred (deduplicated)
            "keywords":                    List[str],  — important non-skill keywords
            "cleaned_jd":                  str,        — cleaned JD text for TF-IDF
            "qualification_requirements":  List[str],  — educational qualifications found
            "min_years_experience":        Optional[Union[int, float]], — minimum years or None
        }
    """
    if not raw_jd or not raw_jd.strip():
        return {
            "required_skills": [],
            "preferred_skills": [],
            "all_skills": [],
            "keywords": [],
            "cleaned_jd": "",
            "qualification_requirements": [],
            "min_years_experience": None,
        }

    cleaned = clean_jd_text(raw_jd)
    blocks = _split_jd_into_blocks(cleaned)

    explicit = _extract_skills_from_text(blocks["required"])
    general = _extract_skills_from_text(blocks["general"])
    preferred_skills = _extract_skills_from_text(blocks["preferred"])

    preferred_only = sorted(set(preferred_skills) - set(explicit))
    required_skills = sorted((set(explicit) | set(general)) - set(preferred_only))

    all_skills = sorted(set(required_skills + preferred_only))

    keywords = _extract_keywords(cleaned)

    qualifications = _extract_qualifications(cleaned)
    min_exp = _extract_min_experience(cleaned)

    return {
        "explicit_required": explicit,
        "required_skills": required_skills,
        "preferred_skills": preferred_only,
        "all_skills": all_skills,
        "keywords": keywords,
        "cleaned_jd": cleaned,
        "qualification_requirements": qualifications,
        "min_years_experience": min_exp,
    }

