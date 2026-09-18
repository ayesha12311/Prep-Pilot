import re
from typing import List, Dict

COMMON_TECH_SKILLS = [
    "python", "java", "c++", "javascript", "react", "node.js", "fastapi", "express",
    "sql", "postgresql", "mongodb", "docker", "kubernetes", "aws", "gcp", "azure",
    "git", "ci/cd", "rest api", "graphql", "machine learning", "data analysis",
    "html", "css", "tailwind", "typescript", "system design", "microservices"
]

class SkillGapService:
    @staticmethod
    def analyze_gap(parsed_skills: List[str], job_description: str) -> Dict:
        jd_lower = job_description.lower()
        parsed_skills_lower = [s.lower() for s in parsed_skills]

        matched = []
        missing = []
        underrepresented = []

        for skill in COMMON_TECH_SKILLS:
            if skill in jd_lower:
                if any(skill in ps for ps in parsed_skills_lower):
                    matched.append(skill.title())
                else:
                    missing.append(skill.title())

        # Generate Actionable Improvement Suggestions
        suggestions = []
        if missing:
            suggestions.append(f"Consider acquiring or highlighting experience in: {', '.join(missing[:5])}.")
        if "System Design" in missing or "microservices" in [m.lower() for m in missing]:
            suggestions.append("Add quantifiable achievements demonstrating architectural or system design decisions.")
        if not suggestions:
            suggestions.append("Your skills closely align with the JD requirements! Ensure your project bullet points quantify impact (e.g. reduced latency by 30%).")

        return {
            "matched_skills": matched,
            "missing_skills": missing,
            "underrepresented_skills": underrepresented,
            "suggestions": suggestions
        }
