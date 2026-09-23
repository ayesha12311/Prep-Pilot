"""
Skill Gap Service — Deterministic Skill Gap Analysis Engine
=============================================================
Computes:
1. Matched skills
2. Missing skills (with deterministic High/Medium/Low priority)
3. Under-represented / needs-improvement skills (evidence score == 1)
4. Overall skill coverage percentage:
       (matched_count + 0.5 * underrepresented_count) / max(total_required, 1) * 100
5. Category breakdown based on canonical taxonomy in info_extractor.py
6. Rule-based, ethical resume improvement suggestions (never encouraging fabrication)
"""

import re
from typing import Any, Dict, List, Optional

from app.services.jd_processor import process_jd
from app.services.matching_engine import match_skills

# ---------------------------------------------------------------------------
# Canonical Skill Category Taxonomy (Derived directly from info_extractor.py)
# ---------------------------------------------------------------------------
SKILL_CATEGORIES: Dict[str, str] = {
    # Languages
    "Python": "Languages",
    "JavaScript": "Languages",
    "TypeScript": "Languages",
    "Java": "Languages",
    "Kotlin": "Languages",
    "Scala": "Languages",
    "C": "Languages",
    "C++": "Languages",
    "C#": "Languages",
    "Go": "Languages",
    "Rust": "Languages",
    "Ruby": "Languages",
    "PHP": "Languages",
    "Swift": "Languages",
    "Dart": "Languages",
    "R": "Languages",

    # Frontend
    "React": "Frontend",
    "Vue.js": "Frontend",
    "Angular": "Frontend",
    "HTML": "Frontend",
    "CSS": "Frontend",
    "Tailwind CSS": "Frontend",
    "Sass": "Frontend",
    "Bootstrap": "Frontend",
    "Webpack": "Frontend",
    "Vite": "Frontend",
    "Flutter": "Frontend",

    # Backend & Frameworks
    "FastAPI": "Backend & Frameworks",
    "Django": "Backend & Frameworks",
    "Flask": "Backend & Frameworks",
    "Express.js": "Backend & Frameworks",
    "Spring": "Backend & Frameworks",
    "Spring Boot": "Backend & Frameworks",
    "Ruby on Rails": "Backend & Frameworks",
    "REST API": "Backend & Frameworks",
    "GraphQL": "Backend & Frameworks",
    "gRPC": "Backend & Frameworks",

    # Databases
    "SQL": "Databases",
    "MySQL": "Databases",
    "PostgreSQL": "Databases",
    "SQLite": "Databases",
    "MongoDB": "Databases",
    "Redis": "Databases",
    "Cassandra": "Databases",
    "Elasticsearch": "Databases",
    "Firebase": "Databases",

    # Cloud & DevOps
    "Docker": "Cloud & DevOps",
    "Kubernetes": "Cloud & DevOps",
    "AWS": "Cloud & DevOps",
    "GCP": "Cloud & DevOps",
    "Azure": "Cloud & DevOps",
    "Terraform": "Cloud & DevOps",
    "Ansible": "Cloud & DevOps",
    "Jenkins": "Cloud & DevOps",
    "CI/CD": "Cloud & DevOps",
    "GitHub Actions": "Cloud & DevOps",
    "GitLab CI": "Cloud & DevOps",
    "Linux": "Cloud & DevOps",
    "Bash": "Cloud & DevOps",
    "Shell Scripting": "Cloud & DevOps",

    # Data & AI
    "Machine Learning": "Data & AI",
    "Deep Learning": "Data & AI",
    "NLP": "Data & AI",
    "Data Science": "Data & AI",
    "Data Analysis": "Data & AI",
    "Pandas": "Data & AI",
    "NumPy": "Data & AI",
    "scikit-learn": "Data & AI",
    "TensorFlow": "Data & AI",
    "Keras": "Data & AI",
    "PyTorch": "Data & AI",
    "Tableau": "Data & AI",
    "Power BI": "Data & AI",
    "Excel": "Data & AI",

    # System Architecture
    "System Design": "System Architecture",
    "Microservices": "System Architecture",
    "Distributed Systems": "System Architecture",
    "Event-Driven Architecture": "System Architecture",
    "Message Queue": "System Architecture",
    "Kafka": "System Architecture",
    "RabbitMQ": "System Architecture",

    # Tools & Methodologies
    "Git": "Tools & Methodologies",
    "GitHub": "Tools & Methodologies",
    "GitLab": "Tools & Methodologies",
    "Bitbucket": "Tools & Methodologies",
    "Agile": "Tools & Methodologies",
    "Scrum": "Tools & Methodologies",
    "Jira": "Tools & Methodologies",
    "Figma": "Tools & Methodologies",
    "Photoshop": "Tools & Methodologies",
    "pytest": "Tools & Methodologies",
    "Jest": "Tools & Methodologies",
    "Selenium": "Tools & Methodologies",
    "Cypress": "Tools & Methodologies",
}


def get_skill_category(skill_name: str) -> str:
    """Return the canonical category of a skill, defaulting to 'Technical Skills'."""
    return SKILL_CATEGORIES.get(skill_name, "Technical Skills")


def calculate_priority(
    skill: str,
    is_required: bool,
    jd_text: str,
    required_skills: List[str],
) -> str:
    """
    Deterministic priority calculation for a missing or under-represented skill:
    - High: Required skill that is completely missing and has strong JD importance/frequency
            (appears >= 2 times in JD, or in the top 3 required skills if list is short).
    - Medium: Underrepresented required skill OR normal missing required skill.
    - Low: Missing preferred/bonus skill.
    """
    if not is_required:
        return "Low"

    clean_text = jd_text or ""
    pattern = re.compile(r'\b' + re.escape(skill) + r'\b', re.IGNORECASE)
    freq = len(pattern.findall(clean_text))

    if freq >= 2:
        return "High"

    if len(required_skills) <= 3 and skill in required_skills:
        return "High"

    return "Medium"


def calculate_skill_coverage(
    matched_count: int,
    underrepresented_count: int,
    total_required: int,
    preferred_count: int = 0,
) -> float:
    """
    Calculate deterministic skill coverage percentage:
    overall_coverage = (matched_count + 0.5 * underrepresented_count) / max(total_required, 1) * 100
    """
    if total_required == 0:
        if preferred_count > 0:
            return round(min(100.0, (matched_count + 0.5 * underrepresented_count) / preferred_count * 100), 1)
        return 100.0 if matched_count > 0 else 0.0

    raw = ((matched_count + 0.5 * underrepresented_count) / total_required) * 100.0
    return round(min(100.0, max(0.0, raw)), 1)


class SkillGapService:

    @staticmethod
    def analyze_gap(
        parsed_skills: List[str],
        job_description: str,
        sections: Dict[str, str] = None,
        match_result: Optional[Dict] = None,
        jd_result: Optional[Dict] = None,
    ) -> Dict[str, Any]:
        """
        Perform deterministic Skill Gap analysis.

        Reuses match_result and jd_result if already computed by the pipeline to
        prevent duplicate processing.
        """
        sec = sections or {}

        # 1. Reuse or run JD processing
        if jd_result is None:
            jd_result = process_jd(job_description)

        required_skills = jd_result.get("required_skills", [])
        preferred_skills = jd_result.get("preferred_skills", [])
        all_jd_skills = jd_result.get("all_skills", [])
        keywords = jd_result.get("keywords", [])

        # 2. Reuse or run skill matching
        if match_result is None:
            match_result = match_skills(
                resume_skills=parsed_skills,
                jd_required_skills=required_skills,
                jd_preferred_skills=preferred_skills,
                sections=sec,
            )

        matched_skills = match_result.get("matched_skills", [])
        missing_skills = match_result.get("missing_skills", [])
        underrepresented_skills = match_result.get("underrepresented_skills", [])
        pref_matched = match_result.get("preferred_matched", [])
        pref_missing = match_result.get("preferred_missing", [])

        # 3. Overall skill coverage
        total_required = len(required_skills)
        matched_count = len(matched_skills)
        underrep_count = len(underrepresented_skills)
        overall_coverage = calculate_skill_coverage(
            matched_count=matched_count,
            underrepresented_count=underrep_count,
            total_required=total_required,
            preferred_count=len(preferred_skills),
        )

        # 4. Detailed missing skills with deterministic priority & category
        missing_details: List[Dict[str, Any]] = []
        for s in missing_skills:
            prio = calculate_priority(
                skill=s,
                is_required=True,
                jd_text=job_description,
                required_skills=required_skills,
            )
            missing_details.append({
                "skill": s,
                "priority": prio,
                "category": get_skill_category(s),
                "is_preferred": False,
            })

        for s in pref_missing:
            if s not in missing_skills:
                missing_details.append({
                    "skill": s,
                    "priority": "Low",
                    "category": get_skill_category(s),
                    "is_preferred": True,
                })

        # Sort missing: High -> Medium -> Low
        priority_order = {"High": 0, "Medium": 1, "Low": 2}
        missing_details.sort(key=lambda item: (priority_order.get(item["priority"], 3), item["skill"]))

        # 5. Detailed needs-improvement / under-represented skills
        needs_improvement: List[Dict[str, Any]] = []
        for s in underrepresented_skills:
            needs_improvement.append({
                "skill": s,
                "priority": "Medium",
                "category": get_skill_category(s),
                "reason": "Mentioned only in passing or summary; lacks project or work experience evidence.",
            })
        needs_improvement.sort(key=lambda item: item["skill"])

        # 6. Detailed matched skills with category
        matched_details: List[Dict[str, Any]] = [
            {
                "skill": s,
                "category": get_skill_category(s),
                "is_preferred": False,
            }
            for s in matched_skills
        ]
        for s in pref_matched:
            if s not in matched_skills:
                matched_details.append({
                    "skill": s,
                    "category": get_skill_category(s),
                    "is_preferred": True,
                })
        matched_details.sort(key=lambda item: item["skill"])

        # 7. Category breakdown
        category_breakdown = _compute_category_breakdown(
            required_skills=required_skills,
            preferred_skills=preferred_skills,
            matched_skills=matched_skills,
            underrepresented_skills=underrepresented_skills,
            missing_skills=missing_skills,
        )

        # 8. Deterministic rule-based resume improvement suggestions
        suggestions = _generate_rule_based_suggestions(
            missing_details=missing_details,
            underrepresented=underrepresented_skills,
            matched=matched_skills,
            keywords=keywords,
            parsed_skills=parsed_skills,
        )

        return {
            # Structured Phase 1 fields
            "matched_skills":          matched_skills,
            "missing_skills":          missing_skills,
            "underrepresented_skills": underrepresented_skills,
            "missing_details":         missing_details,
            "needs_improvement":       needs_improvement,
            "matched_details":         matched_details,
            "skill_coverage": {
                "overall_percentage":    overall_coverage,
                "matched_count":         matched_count,
                "missing_count":         len(missing_skills),
                "underrepresented_count": underrep_count,
                "total_required":        total_required,
                "preferred_count":       len(preferred_skills),
            },
            "category_breakdown":      category_breakdown,
            "preferred_matched":       pref_matched,
            "preferred_missing":       pref_missing,
            "suggestions":             suggestions,

            # Flat backward compatibility aliases
            "matched":                 matched_skills,
            "missing":                 missing_skills,
            "underrepresented":        underrepresented_skills,
        }


def _compute_category_breakdown(
    required_skills: List[str],
    preferred_skills: List[str],
    matched_skills: List[str],
    underrepresented_skills: List[str],
    missing_skills: List[str],
) -> Dict[str, Dict[str, Any]]:
    """Compute category-level coverage metrics for relevant skill categories."""
    categories: Dict[str, Dict[str, Any]] = {}
    matched_set = set(matched_skills)
    underrep_set = set(underrepresented_skills)
    missing_set = set(missing_skills)

    all_active_skills = set(required_skills + preferred_skills + matched_skills)

    for skill in all_active_skills:
        cat = get_skill_category(skill)
        if cat not in categories:
            categories[cat] = {
                "required": 0,
                "matched": 0,
                "underrepresented": 0,
                "missing": 0,
                "skills": [],
            }
        categories[cat]["skills"].append(skill)
        if skill in required_skills:
            categories[cat]["required"] += 1
        if skill in matched_set:
            categories[cat]["matched"] += 1
        elif skill in underrep_set:
            categories[cat]["underrepresented"] += 1
        elif skill in missing_set:
            categories[cat]["missing"] += 1

    # Calculate coverage per category
    for cat, data in categories.items():
        req = data["required"]
        m = data["matched"]
        u = data["underrepresented"]
        if req > 0:
            data["coverage_percentage"] = round(min(100.0, (m + 0.5 * u) / req * 100), 1)
        else:
            data["coverage_percentage"] = 100.0 if m > 0 else 0.0

    return categories


def _generate_rule_based_suggestions(
    missing_details: List[Dict[str, Any]],
    underrepresented: List[str],
    matched: List[str],
    keywords: List[str],
    parsed_skills: List[str],
) -> List[str]:
    """
    Generate ethical, actionable, deterministic suggestions.
    Crucial: Suggestions never encourage fabrication, using wording such as
    'if you have relevant experience'.
    """
    suggestions: List[str] = []

    # 1. Missing required skills (High or Medium priority)
    missing_required = [item["skill"] for item in missing_details if not item.get("is_preferred")]
    if missing_required:
        focus_skills = ", ".join(missing_required[:3])
        suggestions.append(
            f"Consider adding or highlighting {focus_skills} if you have relevant experience."
        )

    # 2. Preferred/bonus skills (Low priority)
    missing_pref = [item["skill"] for item in missing_details if item.get("is_preferred")]
    if missing_pref and len(suggestions) < 3:
        focus_skills = ", ".join(missing_pref[:3])
        suggestions.append(
            f"If you have exposure to {focus_skills}, consider incorporating them with practical examples if you have relevant experience."
        )

    # 3. Under-represented skills (needs improvement in project/experience evidence)
    if underrepresented:
        top_underrep = ", ".join(underrepresented[:3])
        suggestions.append(
            f"Consider highlighting your {top_underrep} experience more clearly in relevant project or experience sections."
        )

    # 4. Architecture / System Design specific guidance if missing
    sys_missing = [s for s in ("System Design", "Microservices", "Distributed Systems") if any(item["skill"] == s for item in missing_details)]
    if sys_missing and len(suggestions) < 4:
        suggestions.append(
            "Consider detailing system architecture or design decisions in your project descriptions if you have worked on scalable systems."
        )

    # 5. Missing JD keywords context (non-skill domain vocabulary)
    if keywords:
        _IGNORED_KEYWORDS = {"required", "preferred", "minimum", "experience", "candidate", "candidates", "skills", "knowledge"}
        resume_lower = {s.lower() for s in parsed_skills}
        missing_kw = [
            kw for kw in keywords
            if kw.lower() not in resume_lower
            and kw.lower() not in _IGNORED_KEYWORDS
            and len(kw) > 3
        ]
        if missing_kw and len(suggestions) < 4:
            suggestions.append(
                f"Consider including key concepts such as '{missing_kw[0]}' if it accurately reflects your background and experience."
            )

    # 6. Strong alignment feedback if candidate matched all required skills
    if not missing_required and not underrepresented:
        suggestions.insert(
            0,
            "Your technical skills show strong alignment with the target job description. Ensure your project and experience bullet points quantify your impact (e.g. performance improvements, users served, or scale delivered)."
        )
    elif not suggestions:
        suggestions.append(
            "Your technical skills show strong alignment with the target job description. Ensure your project and experience bullet points quantify your impact (e.g. performance improvements, users served, or scale delivered)."
        )

    return suggestions
