"""
Weak-category detection + rule-based recommendations for the Aptitude module.
Pure functions: no database, no LLM. Feed in AnswerRecord rows (or section scores).

    analyze_records(records)            -> PerformanceAnalysis   (per-question data)
    analyze_section_scores(scores_dict) -> PerformanceAnalysis   (fallback: section % only)
"""
from collections import defaultdict
from typing import Dict, Iterable, List, Literal, Optional

from pydantic import BaseModel

from app.schemas.aptitude_questions import (
    SECTION_KEYS,
    AnswerRecord,
    normalize_difficulty,
    section_key_for,
)

MIN_ATTEMPTS = 3        # fewer answers than this = not enough data to judge
WEAK_BELOW = 60.0       # accuracy % under this = weak
STRONG_AT_LEAST = 80.0  # accuracy % at/over this = strong
SLOW_AVG_SECONDS = 90   # average time per question above this = slow
RUSH_AVG_SECONDS = 20   # below this AND low accuracy = probably rushing
MAX_RECOMMENDATIONS = 6

SECTION_LABELS = {
    "quant": "Quantitative Aptitude",
    "logical": "Logical Reasoning",
    "verbal": "Verbal Ability",
    "technical": "Technical",
}

Status = Literal["weak", "ok", "strong", "insufficient_data"]


class CategoryStat(BaseModel):
    name: str                      # "SQL", "Logical Reasoning", or a difficulty like "Easy"
    section: Optional[str] = None  # quant / logical / verbal / technical
    attempted: int
    correct: int
    accuracy: float                # percent, 0-100
    avg_time_seconds: Optional[float] = None
    status: Status


class Recommendation(BaseModel):
    priority: int                  # 1 = most important
    kind: str                      # weak_category | difficulty | speed | accuracy | more_data | keep_going | start
    category: Optional[str] = None
    text: str
    detail: str = ""


class PerformanceAnalysis(BaseModel):
    total_attempted: int
    overall_accuracy: float
    categories: List[CategoryStat] = []
    by_difficulty: List[CategoryStat] = []
    weak_categories: List[str] = []
    strong_categories: List[str] = []
    recommendations: List[Recommendation] = []


def _status(attempted: int, accuracy: float, min_attempts: int = MIN_ATTEMPTS) -> Status:
    if attempted < min_attempts:
        return "insufficient_data"
    if accuracy < WEAK_BELOW:
        return "weak"
    if accuracy >= STRONG_AT_LEAST:
        return "strong"
    return "ok"


def _stat(name: str, section: Optional[str], rows: List[AnswerRecord]) -> CategoryStat:
    attempted = len(rows)
    correct = sum(1 for r in rows if r.is_correct)
    accuracy = round(100.0 * correct / attempted, 1) if attempted else 0.0
    times = [r.time_taken_seconds for r in rows if r.time_taken_seconds is not None]
    avg_time = round(sum(times) / len(times), 1) if times else None
    return CategoryStat(
        name=name, section=section, attempted=attempted, correct=correct,
        accuracy=accuracy, avg_time_seconds=avg_time, status=_status(attempted, accuracy),
    )


def _category_text(c: CategoryStat) -> str:
    if c.section == "technical":
        return f"Practice {c.name} questions"
    return f"Improve {c.name} accuracy"


# ---------------------------------------------------------------------------
# Main analysis from per-question data
# ---------------------------------------------------------------------------
def analyze_records(records: Iterable[AnswerRecord]) -> PerformanceAnalysis:
    records = list(records)
    if not records:
        return PerformanceAnalysis(
            total_attempted=0, overall_accuracy=0.0,
            recommendations=[Recommendation(
                priority=3, kind="start",
                text="Take your first aptitude test to get personalised recommendations.")],
        )

    # --- per category ---
    groups: Dict[str, List[AnswerRecord]] = defaultdict(list)
    display: Dict[str, str] = {}
    for r in records:
        key = r.category.strip().lower()
        display.setdefault(key, r.category.strip())
        groups[key].append(r)
    categories = [_stat(display[k], section_key_for(display[k]), rows) for k, rows in groups.items()]
    categories.sort(key=lambda c: (c.status == "insufficient_data", c.accuracy))

    # --- per difficulty ---
    dgroups: Dict[str, List[AnswerRecord]] = defaultdict(list)
    for r in records:
        dgroups[normalize_difficulty(r.difficulty) or "Medium"].append(r)
    by_difficulty = [_stat(d, None, dgroups[d]) for d in ("Easy", "Medium", "Hard") if d in dgroups]
    diff = {d.name: d for d in by_difficulty}

    total = len(records)
    overall = round(100.0 * sum(1 for r in records if r.is_correct) / total, 1)

    analysis = PerformanceAnalysis(
        total_attempted=total,
        overall_accuracy=overall,
        categories=categories,
        by_difficulty=by_difficulty,
        weak_categories=[c.name for c in categories if c.status == "weak"],
        strong_categories=[c.name for c in categories if c.status == "strong"],
    )

    recs: List[Recommendation] = []

    # 1) Weak categories (worst first)
    for c in categories:
        if c.status == "weak":
            recs.append(Recommendation(
                priority=1, kind="weak_category", category=c.name, text=_category_text(c),
                detail=f"{c.accuracy:.0f}% correct over {c.attempted} questions"))

    # 2) Difficulty progression
    easy, medium, hard = diff.get("Easy"), diff.get("Medium"), diff.get("Hard")
    if easy and easy.attempted >= MIN_ATTEMPTS and easy.accuracy < 70:
        recs.append(Recommendation(
            priority=1, kind="difficulty",
            text="Revise the fundamentals with Easy questions before moving up",
            detail=f"Easy accuracy is {easy.accuracy:.0f}%"))
    elif easy and easy.attempted >= MIN_ATTEMPTS and easy.accuracy >= STRONG_AT_LEAST \
            and (medium is None or medium.attempted < 0.25 * total):
        recs.append(Recommendation(
            priority=2, kind="difficulty", text="Attempt more medium-level questions",
            detail=f"You score {easy.accuracy:.0f}% on Easy but have tried few Medium questions"))
    elif medium and medium.attempted >= MIN_ATTEMPTS and medium.accuracy >= 75 \
            and (hard is None or hard.attempted < 0.2 * total):
        recs.append(Recommendation(
            priority=2, kind="difficulty", text="Challenge yourself with more hard-level questions",
            detail=f"Medium accuracy is {medium.accuracy:.0f}%"))

    # 3) Speed (only if timing data exists)
    times = [r.time_taken_seconds for r in records if r.time_taken_seconds is not None]
    if len(times) >= 5:
        avg_t = sum(times) / len(times)
        if avg_t > SLOW_AVG_SECONDS:
            recs.append(Recommendation(
                priority=2, kind="speed", text="Practice timed question sets to improve your speed",
                detail=f"Average {avg_t:.0f}s per question"))
        elif avg_t < RUSH_AVG_SECONDS and overall < WEAK_BELOW:
            recs.append(Recommendation(
                priority=2, kind="accuracy", text="Slow down and read each question carefully",
                detail=f"Average {avg_t:.0f}s per question with {overall:.0f}% accuracy"))

    # 4) Categories we cannot judge yet
    for c in categories:
        if c.status == "insufficient_data":
            recs.append(Recommendation(
                priority=3, kind="more_data", category=c.name,
                text=f"Attempt a few more {c.name} questions so your level can be measured",
                detail=f"Only {c.attempted} answered so far"))

    if not recs:
        recs.append(Recommendation(
            priority=3, kind="keep_going",
            text="Great consistency - keep practising mixed sets to stay sharp"))

    recs.sort(key=lambda r: r.priority)  # stable: keeps worst-first order inside a priority
    analysis.recommendations = recs[:MAX_RECOMMENDATIONS]
    return analysis


# ---------------------------------------------------------------------------
# Fallback: only section percentages are available (e.g. AptitudeResult.section_scores)
# ---------------------------------------------------------------------------
def analyze_section_scores(section_scores: Dict[str, float]) -> PerformanceAnalysis:
    """Assumes scores are percentages (0-100). Attempt counts are unknown, so none are judged 'insufficient'."""
    cats: List[CategoryStat] = []
    for key in SECTION_KEYS:
        if key not in section_scores or section_scores[key] is None:
            continue
        pct = round(float(section_scores[key]), 1)
        cats.append(CategoryStat(
            name=SECTION_LABELS[key], section=key, attempted=0, correct=0,
            accuracy=pct, status=_status(999, pct)))
    cats.sort(key=lambda c: c.accuracy)

    recs = [Recommendation(priority=1, kind="weak_category", category=c.name,
                           text=_category_text(c), detail=f"Section score {c.accuracy:.0f}%")
            for c in cats if c.status == "weak"]
    if not recs:
        recs.append(Recommendation(priority=3, kind="keep_going",
                                   text="No weak sections - try harder questions to keep improving"))
    overall = round(sum(c.accuracy for c in cats) / len(cats), 1) if cats else 0.0
    return PerformanceAnalysis(
        total_attempted=0, overall_accuracy=overall, categories=cats,
        weak_categories=[c.name for c in cats if c.status == "weak"],
        strong_categories=[c.name for c in cats if c.status == "strong"],
        recommendations=recs[:MAX_RECOMMENDATIONS],
    )