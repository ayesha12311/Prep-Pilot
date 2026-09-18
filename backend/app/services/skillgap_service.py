"""
Skill Gap Service — Member 3 (updated) / Member 4 integration point
====================================================================
Wraps the real matching_engine for skill gap analysis.

This service is the integration point for Member 4 (Skill Gap Analysis module).
Member 4 can call SkillGapService.analyze_gap() directly, or consume the
skill_gaps field already stored in ResumeReport.

The analyze_gap() signature is backward-compatible with the old version
(takes parsed_skills + job_description), but now uses the real matching engine
and JD processor instead of a hardcoded skill list.
"""

from typing import Dict, List

from app.services.jd_processor import process_jd
from app.services.matching_engine import match_skills
from app.services.section_detector import detect_sections


class SkillGapService:

    @staticmethod
    def analyze_gap(
        parsed_skills: List[str],
        job_description: str,
        sections: Dict[str, str] = None,
    ) -> Dict:
        """
        Perform skill gap analysis.

        Args:
            parsed_skills:   Skills extracted from resume (normalised canonical names).
            job_description: Raw JD text.
            sections:        Optional pre-detected sections for evidence scoring.
                             If not provided, evidence scoring is skipped (all found
                             skills in the list are treated as PRESENT).

        Returns:
            {
                "matched_skills":          List[str],
                "missing_skills":          List[str],
                "underrepresented_skills": List[str],
                "preferred_matched":       List[str],
                "preferred_missing":       List[str],
                "suggestions":             List[str],
            }

        Integration note for Member 4:
            This dict is also stored in ResumeReport.skill_gaps and the
            full structured fields (underrepresented_skills, etc.) are in the
            top-level ResumeReport columns.  Member 4 can consume either.
        """
        # Process JD
        jd_result = process_jd(job_description)

        # Use sections if provided, else use empty dict (skills-list matching only)
        sec = sections or {}

        # Match
        match_result = match_skills(
            resume_skills=parsed_skills,
            jd_required_skills=jd_result["required_skills"],
            jd_preferred_skills=jd_result["preferred_skills"],
            sections=sec,
        )

        # Generate improvement suggestions
        suggestions = _generate_suggestions(
            missing=match_result["missing_skills"],
            underrepresented=match_result["underrepresented_skills"],
            matched=match_result["matched_skills"],
        )

        return {
            "matched_skills":          match_result["matched_skills"],
            "missing_skills":          match_result["missing_skills"],
            "underrepresented_skills": match_result["underrepresented_skills"],
            "preferred_matched":       match_result["preferred_matched"],
            "preferred_missing":       match_result["preferred_missing"],
            "suggestions":             suggestions,
        }


def _generate_suggestions(
    missing: List[str],
    underrepresented: List[str],
    matched: List[str],
) -> List[str]:
    """Generate actionable resume improvement suggestions."""
    suggestions = []

    if missing:
        top_missing = missing[:5]
        suggestions.append(
            f"Add or highlight experience with: {', '.join(top_missing)}."
        )

    if underrepresented:
        top_under = underrepresented[:3]
        suggestions.append(
            f"Strengthen your resume evidence for: {', '.join(top_under)}. "
            "Add project or work experience bullet points that demonstrate practical usage."
        )

    if not missing and not underrepresented:
        suggestions.append(
            "Your skills align well with the JD. Ensure your bullet points "
            "quantify impact (e.g. 'improved performance by 30%')."
        )

    if "System Design" in missing or "Microservices" in missing:
        suggestions.append(
            "Add an architecture or system design section describing systems you have built."
        )

    return suggestions
