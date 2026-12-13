"""Compute JD coverage and evidence-based resume suggestions."""

import re
from typing import Any, Dict, List, Optional

from app.services.info_extractor import SKILL_NORMALIZATION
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
) -> Optional[str]:
    if not is_required:
        return "Low"
    if skill in required_skills:
        return "High"
    aliases = [re.escape(k) for k, v in SKILL_NORMALIZATION.items() if v == skill]
    pattern = r"(?<!\w)(?:" + "|".join(aliases or [re.escape(skill)]) + r")(?!\w)"
    if len(re.findall(pattern, jd_text, re.I)) >= 2:
        return "High"
    return None


def calculate_skill_coverage(matched_count, underrepresented_count, total_required, preferred_count=0):
    """Weak mentions are already included in matched_count."""
    total = total_required + preferred_count
    return round(100 * matched_count / total, 1) if total else 0.0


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

        explicit = jd_result.get("explicit_required", [])
        required_skills = jd_result.get("required_skills", [])
        preferred_skills = jd_result.get("preferred_skills", [])
        all_jd_skills = jd_result.get("all_skills", [])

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
                is_required=s not in preferred_skills,
                jd_text=job_description,
                required_skills=explicit,
            )
            missing_details.append({
                "skill": s,
                "priority": prio,
                "category": get_skill_category(s),
                "is_preferred": s in preferred_skills,
            })

        # Sort missing: Explicit and repeated skills first
        priority_order = {"High": 0, "Low": 1}
        missing_details.sort(key=lambda item: (priority_order.get(item["priority"], 3), item["skill"]))

        # 5. Detailed needs-improvement / under-represented skills
        needs_improvement: List[Dict[str, Any]] = []
        for s in underrepresented_skills:
            needs_improvement.append({
                "skill": s,
                "priority": calculate_priority(s, s not in preferred_skills, job_description, explicit),
                "category": get_skill_category(s),
                "reason": "Mentioned only in passing or summary; lacks project or work experience evidence.",
            })
        needs_improvement.sort(key=lambda item: item["skill"])

        # 6. Detailed matched skills with category
        matched_details: List[Dict[str, Any]] = [
            {
                "skill": s,
                "category": get_skill_category(s),
                "is_preferred": s in preferred_skills,
            }
            for s in matched_skills
        ]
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
        suggestions = []
        if underrepresented_skills:
            skill = underrepresented_skills[0]
            suggestions.append(
                f"{skill} appears only in passing. If you have used it in a project, "
                "describe the problem you solved and the result."
            )
        if missing_details:
            skill = missing_details[0]["skill"]
            suggestions.append(
                f"If you have relevant experience with {skill}, describe one task where you used it. "
                "Otherwise, leave it off your resume."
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
                "total_skills":          len(all_jd_skills),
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
        if skill in underrep_set:
            categories[cat]["underrepresented"] += 1
        elif skill in missing_set:
            categories[cat]["missing"] += 1

    for data in categories.values():
        data["coverage_percentage"] = round(100 * data["matched"] / len(data["skills"]), 1)
    return categories


def group_resume_skills(skills):
    groups = {name: [] for name in ("Languages", "Web", "Databases", "Tools", "Other")}
    categories = {
        "Languages": "Languages", "Frontend": "Web", "Backend & Frameworks": "Web",
        "Databases": "Databases", "Cloud & DevOps": "Tools", "Tools & Methodologies": "Tools",
    }
    for skill in skills:
        groups[categories.get(get_skill_category(skill), "Other")].append(skill)
    return {key: value for key, value in groups.items() if value}


_SKILL_ACTIONS = {
    "Data Structures": ("Explain a data structure choice", "If you have used a queue, map or tree, explain why it fit the task."),
    "REST API": ("Describe an endpoint", "If you built a REST API, name one endpoint and what it returned."),
    "Testing/TDD": ("Show how you tested a feature", "If you wrote tests, describe one edge case they caught."),
    "System Design": ("Explain a design decision", "If you designed a system, describe one trade-off you made."),
    "Microservices": ("Clarify service boundaries", "If you worked on microservices, describe how two services exchanged data."),
}


def improvement_actions(gaps, sections, issues):
    actions = []

    def add(title, advice, part):
        actions.append({"title": title, "advice": advice, "part": part})

    missing = gaps["missing_details"]
    if missing:
        skill = missing[0]["skill"]
        title, advice = _SKILL_ACTIONS.get(skill, (
            f"Check your {skill} experience",
            f"If you have used {skill}, describe a task you completed with it.",
        ))
        add(title, advice, "Skill match")
    for issue in issues:
        if issue.get("check") == "email":
            add("Make your email easy to find", "Place a contact email beside your name in the document text.", "Completeness")
        elif issue.get("check") == "phone":
            add("Include a contact number", "If you accept calls, put your phone number beside your email.", "Completeness")
    if "skills" not in sections:
        add("Group your skills", "List tools you use under a Skills heading.", "Structure")
    if "experience" not in sections and "projects" not in sections:
        add("Describe a project", "Use a Projects heading and explain your contribution to a real project.", "Structure")
    if "education" not in sections:
        add("Label your education", "Group your qualifications and institutions under Education.", "Structure")
    if gaps["underrepresented_skills"]:
        skill = gaps["underrepresented_skills"][0]
        add(f"Give {skill} context", f"If applicable, explain how you used {skill} and what changed.", "Text relevance")
    for item in missing[1:]:
        if item["skill"] in _SKILL_ACTIONS:
            title, advice = _SKILL_ACTIONS[item["skill"]]
            add(title, advice, "Skill match")
    return actions[:3]
