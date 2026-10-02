"""
Aptitude Selector Service — Member 2: JD-Based Question Selection & Weighting
=============================================================================
Selects a tailored, balanced set of aptitude questions based on:
1. Job Description text (skills and keywords extracted via jd_processor)
2. Candidate's target role (e.g. "Full Stack Developer", "Software Engineer")
3. Selected difficulty ("All", "Easy", "Medium", "Hard")
4. Target question count (default 10)

Principles:
- Deterministic and rule-based (no randomness/LLM hallucination).
- Maintains campus/industry balance: foundational placement aptitude (Quantitative,
  Logical Reasoning, Verbal Ability) + JD-weighted technical domain questions.
- Prioritizes questions tagged with the candidate's target role.
- Dynamic shortfall reallocation ensures the exact requested question count is met.
"""

from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models.aptitude_question import AptitudeQuestion
from app.services.jd_processor import process_jd

# ---------------------------------------------------------------------------
# Canonical Foundational Aptitude Categories
# ---------------------------------------------------------------------------
FOUNDATIONAL_CATEGORIES = ["Quantitative", "Logical Reasoning", "Verbal Ability"]

# ---------------------------------------------------------------------------
# Skill / Keyword to Aptitude Category Mapping
# ---------------------------------------------------------------------------
SKILL_KEYWORD_CATEGORY_MAP: Dict[str, List[str]] = {
    # Programming & OOP
    "python": ["Programming", "OOP"],
    "java": ["Programming", "OOP"],
    "c": ["Programming"],
    "c++": ["Programming", "OOP"],
    "c#": ["Programming", "OOP"],
    "oop": ["OOP", "Programming"],
    "object-oriented": ["OOP"],
    "programming": ["Programming"],
    "coding": ["Programming"],
    "backend": ["Programming", "System Design"],

    # Frontend
    "javascript": ["JavaScript", "Programming"],
    "typescript": ["JavaScript", "Programming"],
    "react": ["React", "JavaScript"],
    "html": ["JavaScript"],
    "css": ["JavaScript"],
    "frontend": ["JavaScript", "React"],
    "web development": ["JavaScript", "React"],

    # Databases
    "sql": ["SQL", "DBMS"],
    "mysql": ["SQL", "DBMS"],
    "postgresql": ["SQL", "DBMS"],
    "sqlite": ["SQL", "DBMS"],
    "database": ["SQL", "DBMS"],
    "databases": ["SQL", "DBMS"],
    "dbms": ["DBMS", "SQL"],
    "mongodb": ["DBMS"],
    "nosql": ["DBMS"],

    # Core CS & Architecture
    "data structures": ["Data Structures", "Algorithms"],
    "data structure": ["Data Structures", "Algorithms"],
    "algorithms": ["Algorithms", "Data Structures"],
    "dsa": ["Data Structures", "Algorithms"],
    "system design": ["System Design", "Computer Networks"],
    "architecture": ["System Design"],
    "microservices": ["System Design"],
    "distributed systems": ["System Design"],
    "api": ["System Design", "Computer Networks"],
    "apis": ["System Design", "Computer Networks"],
    "rest": ["System Design", "Computer Networks"],
    "network": ["Computer Networks"],
    "networks": ["Computer Networks"],
    "networking": ["Computer Networks"],
    "operating systems": ["Programming", "System Design"],
}

# ---------------------------------------------------------------------------
# Target Role Category Boosts
# ---------------------------------------------------------------------------
ROLE_CATEGORY_BOOSTS: Dict[str, List[str]] = {
    "software": ["Programming", "Data Structures", "Algorithms", "OOP", "SQL"],
    "full stack": ["JavaScript", "React", "SQL", "Programming", "System Design"],
    "frontend": ["JavaScript", "React", "Programming"],
    "backend": ["Programming", "SQL", "DBMS", "System Design", "OOP"],
    "data analyst": ["SQL", "DBMS", "Quantitative", "Logical Reasoning"],
    "data scientist": ["Quantitative", "Algorithms", "Programming", "SQL"],
    "qa": ["Programming", "Logical Reasoning", "SQL", "DBMS"],
    "devops": ["Computer Networks", "System Design", "Programming"],
}


def extract_jd_category_weights(
    job_description: Optional[str],
    target_role: Optional[str] = None,
    total_questions: int = 10,
) -> Dict[str, int]:
    """
    Calculate the number of questions to allocate per category.
    Returns a dict mapping category name -> question quota, summing exactly to total_questions.
    """
    if total_questions <= 0:
        total_questions = 10

    # 1. Base foundational allocation (approx 35-40% of test)
    # Quant: ~15%, Logical: ~15%, Verbal: ~10%
    foundational_quota = max(1, round(total_questions * 0.35))
    quant_quota = max(1, round(foundational_quota * 0.40))
    logical_quota = max(1, round(foundational_quota * 0.35))
    verbal_quota = max(1, foundational_quota - quant_quota - logical_quota)

    category_quotas: Dict[str, int] = {
        "Quantitative": quant_quota,
        "Logical Reasoning": logical_quota,
        "Verbal Ability": verbal_quota,
    }

    remaining_slots = total_questions - sum(category_quotas.values())

    # 2. Extract technical skill & keyword hits from JD
    tech_category_scores: Dict[str, int] = {}

    if job_description and job_description.strip():
        jd_data = process_jd(job_description)
        skills = jd_data.get("all_skills", [])
        keywords = jd_data.get("keywords", [])

        # Match skills to categories
        for skill in skills:
            cat_list = SKILL_KEYWORD_CATEGORY_MAP.get(skill.lower(), [])
            for cat in cat_list:
                tech_category_scores[cat] = tech_category_scores.get(cat, 0) + 3

        # Match keywords to categories
        for kw in keywords:
            cat_list = SKILL_KEYWORD_CATEGORY_MAP.get(kw.lower(), [])
            for cat in cat_list:
                tech_category_scores[cat] = tech_category_scores.get(cat, 0) + 1

    # 3. Apply target role boosts
    if target_role and target_role.strip():
        role_lower = target_role.lower()
        for role_key, boosted_cats in ROLE_CATEGORY_BOOSTS.items():
            if role_key in role_lower:
                for cat in boosted_cats:
                    tech_category_scores[cat] = tech_category_scores.get(cat, 0) + 4

    # 4. If no technical signals detected, fallback to standard technical domains
    if not tech_category_scores:
        default_tech = ["SQL", "OOP", "DBMS", "Programming", "Data Structures", "JavaScript"]
        for cat in default_tech:
            tech_category_scores[cat] = 1

    # 5. Distribute remaining slots proportionally across top scoring technical categories
    # Sort categories by score descending, then by name for determinism
    sorted_tech = sorted(tech_category_scores.items(), key=lambda x: (-x[1], x[0]))

    assigned_tech = 0
    idx = 0
    while assigned_tech < remaining_slots:
        cat_name, _ = sorted_tech[idx % len(sorted_tech)]
        category_quotas[cat_name] = category_quotas.get(cat_name, 0) + 1
        assigned_tech += 1
        idx += 1

    return category_quotas


def select_questions_for_jd(
    db: Session,
    target_role: Optional[str] = None,
    job_description: Optional[str] = None,
    num_questions: int = 10,
    difficulty: str = "All",
) -> List[AptitudeQuestion]:
    """
    Selects exactly `num_questions` from the question bank matching JD weights,
    target role tags, and difficulty preference.
    """
    all_db_questions: List[AptitudeQuestion] = db.query(AptitudeQuestion).all()
    if not all_db_questions:
        return []

    target_count = min(num_questions, len(all_db_questions))
    quotas = extract_jd_category_weights(job_description, target_role, target_count)

    selected: List[AptitudeQuestion] = []
    selected_ids = set()

    role_str = (target_role or "").strip().lower()
    diff_str = (difficulty or "All").strip().capitalize()

    # Helper scoring function for individual question suitability
    def question_suitability(q: AptitudeQuestion) -> Tuple[int, int, int]:
        # Role match score: 2 if matches target role, 0 otherwise
        role_score = 0
        if role_str and q.role_tags:
            if any(role_str in tag.lower() for tag in q.role_tags):
                role_score = 2

        # Difficulty match score: 2 if exact match, 1 if adjacent or All, 0 otherwise
        diff_score = 1
        if diff_str != "All":
            if q.difficulty == diff_str:
                diff_score = 2
            elif (diff_str == "Medium" and q.difficulty in ("Easy", "Hard")) or \
                 (diff_str in ("Easy", "Hard") and q.difficulty == "Medium"):
                diff_score = 1
            else:
                diff_score = 0

        # Return tuple: higher is better; ID is tie-breaker for deterministic output
        return (role_score, diff_score, -q.id)

    # 1. Primary pass: satisfy each category's quota
    shortfall = 0
    for category, quota in quotas.items():
        candidates = [
            q for q in all_db_questions
            if q.category.lower() == category.lower() and q.id not in selected_ids
        ]
        candidates.sort(key=question_suitability, reverse=True)

        take_count = min(quota, len(candidates))
        for q in candidates[:take_count]:
            selected.append(q)
            selected_ids.add(q.id)

        if take_count < quota:
            shortfall += (quota - take_count)

    # 2. Shortfall reallocation pass: fill remaining slots from any remaining available questions
    if shortfall > 0:
        remaining_candidates = [
            q for q in all_db_questions
            if q.id not in selected_ids
        ]
        remaining_candidates.sort(key=question_suitability, reverse=True)

        for q in remaining_candidates[:shortfall]:
            selected.append(q)
            selected_ids.add(q.id)

    # 3. Final safety check: ensure exact count if bank has enough questions
    if len(selected) < target_count:
        for q in all_db_questions:
            if q.id not in selected_ids:
                selected.append(q)
                selected_ids.add(q.id)
                if len(selected) == target_count:
                    break

    return selected[:target_count]
