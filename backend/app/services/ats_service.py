"""
ATS Service — Member 3: Resume Parsing + ATS Scoring
=====================================================
Calculates ATS compatibility score using four transparent components.

ATS Score Weights (Milestone 1)
--------------------------------
Centralised in ATS_WEIGHTS — change here to affect the entire scoring engine.

    text_similarity  = 0.60  (60%)  TF-IDF cosine similarity, resume vs JD
    skill_match      = 0.25  (25%)  required-skill match ratio
    resume_structure = 0.10  (10%)  detected-section quality score
    completeness     = 0.05  ( 5%)  basic contact/section completeness

Final score is 0–100, rounded to one decimal place.

Score breakdown reflects the ACTUAL weighted contributions, not display-only
dummy values.

Backward compatibility note:
    calculate_ats_score() now accepts structured args but still works if called
    with just (resume_text, job_description) for legacy callers (e2e test).
"""

from typing import Dict, List, Optional

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# ---------------------------------------------------------------------------
# Centralised weight configuration
# ---------------------------------------------------------------------------
ATS_WEIGHTS: Dict[str, float] = {
    "text_similarity":  0.60,
    "skill_match":      0.25,
    "resume_structure": 0.10,
    "completeness":     0.05,
}

# Sanity-check: weights must sum to 1.0
assert abs(sum(ATS_WEIGHTS.values()) - 1.0) < 1e-6, \
    "ATS_WEIGHTS must sum to 1.0"

# Sections that contribute to the structure score (out of 5 key sections)
_STRUCTURE_SECTIONS = {"skills", "education", "experience", "projects", "summary"}

# Minimum text length to consider a resume non-trivially short
_MIN_RESUME_CHARS = 100


class ATSService:
    """
    Calculates ATS compatibility score between resume and job description.

    The public API maintains backward compatibility with the existing
    calculate_ats_score(resume_text, job_description) signature while adding
    richer structured inputs when available.
    """

    # ------------------------------------------------------------------
    # Component calculators (all return 0–100 sub-scores)
    # ------------------------------------------------------------------

    @staticmethod
    def _text_similarity_score(resume_text: str, jd_text: str) -> float:
        """TF-IDF cosine similarity, scaled to 0–100."""
        if not resume_text.strip() or not jd_text.strip():
            return 0.0
        try:
            vectorizer = TfidfVectorizer(stop_words='english', min_df=1)
            matrix = vectorizer.fit_transform([resume_text, jd_text])
            sim = cosine_similarity(matrix[0:1], matrix[1:2])[0][0]
            return round(float(sim) * 100, 2)
        except Exception:
            return 0.0

    @staticmethod
    def _skill_match_score(
        matched_skills: List[str],
        missing_skills: List[str],
        underrepresented_skills: List[str],
    ) -> float:
        """
        Required skill match ratio, scaled to 0–100.

        Fully matched skills count 1.0 each.
        Under-represented skills count 0.4 each (partial credit).
        Missing skills count 0.
        """
        total = len(matched_skills) + len(missing_skills) + len(underrepresented_skills)
        if total == 0:
            return 0.0
        score = len(matched_skills) + 0.4 * len(underrepresented_skills)
        return round(min(score / total * 100, 100), 2)

    @staticmethod
    def _structure_score(detected_sections: Dict[str, str]) -> float:
        """
        Score based on presence of key resume sections, scaled to 0–100.

        Each of the 5 key sections found = 20 points.

        Fresher fairness: if the 'experience' section is absent but the
        'projects' section is present, projects substitutes for experience
        in this count.  A student/fresher with substantial projects is not
        penalised for lacking corporate work history.
        """
        sections_to_check = set(_STRUCTURE_SECTIONS)

        # Substitute projects for experience when experience is missing
        if "experience" not in detected_sections and "projects" in detected_sections:
            sections_to_check = (sections_to_check - {"experience"}) | {"projects"}

        found = sum(1 for sec in sections_to_check if sec in detected_sections)
        return round((found / len(_STRUCTURE_SECTIONS)) * 100, 2)

    @staticmethod
    def _completeness_score(resume_text: str, detected_sections: Dict[str, str]) -> float:
        """
        Basic completeness: checks for email, phone, and minimum text length.
        Scaled to 0–100.
        """
        import re
        score = 0
        max_score = 4

        # Email present
        if re.search(r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}', resume_text):
            score += 1

        # Phone present (basic international pattern)
        if re.search(r'[\+\d][\d\s\-\(\)]{7,15}\d', resume_text):
            score += 1

        # Resume has sufficient text
        if len(resume_text.strip()) >= _MIN_RESUME_CHARS:
            score += 1

        # At least 3 sections detected
        if len(detected_sections) >= 3:
            score += 1

        return round((score / max_score) * 100, 2)

    # ------------------------------------------------------------------
    # Main public method
    # ------------------------------------------------------------------

    @classmethod
    def calculate_ats_score(
        cls,
        resume_text: str,
        job_description: str,
        matched_skills: Optional[List[str]] = None,
        missing_skills: Optional[List[str]] = None,
        underrepresented_skills: Optional[List[str]] = None,
        detected_sections: Optional[Dict[str, str]] = None,
        matched_keywords: Optional[List[str]] = None,
        missing_keywords: Optional[List[str]] = None,
    ) -> Dict:
        """
        Calculate the full ATS compatibility score.

        Args:
            resume_text:            Cleaned resume text.
            job_description:        Cleaned JD text.
            matched_skills:         Fully matched required skills.
            missing_skills:         Missing required skills.
            underrepresented_skills:Skills with weak evidence.
            detected_sections:      Section dict for structure/completeness scoring.
            matched_keywords:       (optional) for legacy compatibility — if not
                                    provided, derived from TF-IDF features.
            missing_keywords:       (optional) for legacy compatibility.

        Returns:
            {
                "ats_score":         float,  # 0–100
                "score_breakdown":   dict,   # component raw scores * weights
                "matched_keywords":  list,
                "missing_keywords":  list,
            }
        """
        # Defaults for optional structured inputs
        matched_skills = matched_skills or []
        missing_skills = missing_skills or []
        underrepresented_skills = underrepresented_skills or []
        detected_sections = detected_sections or {}

        # --- Component sub-scores (each 0–100) ---
        c_text   = cls._text_similarity_score(resume_text, job_description)
        c_skill  = cls._skill_match_score(matched_skills, missing_skills, underrepresented_skills)
        c_struct = cls._structure_score(detected_sections)
        c_comp   = cls._completeness_score(resume_text, detected_sections)

        # --- Weighted ATS score ---
        ats_score = (
            c_text   * ATS_WEIGHTS["text_similarity"]  +
            c_skill  * ATS_WEIGHTS["skill_match"]      +
            c_struct * ATS_WEIGHTS["resume_structure"] +
            c_comp   * ATS_WEIGHTS["completeness"]
        )
        ats_score = round(min(ats_score, 100.0), 1)

        # Score breakdown shows the ACTUAL weighted contribution of each component
        breakdown = {
            "text_similarity":  round(c_text   * ATS_WEIGHTS["text_similarity"],  1),
            "skill_match":      round(c_skill  * ATS_WEIGHTS["skill_match"],      1),
            "resume_structure": round(c_struct * ATS_WEIGHTS["resume_structure"], 1),
            "completeness":     round(c_comp   * ATS_WEIGHTS["completeness"],     1),
            # Raw sub-scores for transparency
            "_raw_text_similarity":  c_text,
            "_raw_skill_match":      c_skill,
            "_raw_resume_structure": c_struct,
            "_raw_completeness":     c_comp,
        }

        # --- Keyword matching for dashboard display ---
        # If not provided, derive from TF-IDF features
        if matched_keywords is None or missing_keywords is None:
            mk, misk = cls._derive_keyword_matches(resume_text, job_description)
            matched_keywords = mk if matched_keywords is None else matched_keywords
            missing_keywords = misk if missing_keywords is None else missing_keywords

        return {
            "ats_score":        ats_score,
            "score_breakdown":  breakdown,
            "matched_keywords": matched_keywords[:20],
            "missing_keywords": missing_keywords[:20],
        }

    @staticmethod
    def _derive_keyword_matches(resume_text: str, jd_text: str):
        """Derive keyword match lists from TF-IDF features (legacy helper)."""
        if not resume_text.strip() or not jd_text.strip():
            return [], []
        try:
            vectorizer = TfidfVectorizer(stop_words='english', min_df=1)
            matrix = vectorizer.fit_transform([resume_text, jd_text])
            features = vectorizer.get_feature_names_out()
            rv = matrix[0].toarray()[0]
            jv = matrix[1].toarray()[0]
            matched = [features[i] for i, _ in enumerate(features) if jv[i] > 0 and rv[i] > 0]
            missing  = [features[i] for i, _ in enumerate(features) if jv[i] > 0 and rv[i] == 0]
            return matched, missing
        except Exception:
            return [], []
