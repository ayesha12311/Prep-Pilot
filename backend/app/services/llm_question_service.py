"""
LLM-powered question generation, validation and explanations for the Aptitude module.

Public API:
    generate_questions(category, count, difficulty, role, jd_text, existing_texts) -> list[QuestionDraft]
    ensure_questions(db, category, count, difficulty, role, jd_text)               -> list[AptitudeQuestion]
    get_or_generate_explanation(db, question_row)                                  -> str
"""
import logging
import random
from typing import Iterable, List, Optional, Set

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.generated_question_meta import GeneratedQuestionMeta
from app.schemas.aptitude_questions import (
    SECTION_KEYS,
    QuestionDraft,
    normalize_difficulty,
    section_key_for,
)
from app.services.llm_service import LLMError, generate_json, generate_text, is_configured
from app.services.question_validator import normalize_text, validate_draft, verify_batch

logger = logging.getLogger(__name__)


class QuestionModelMissing(RuntimeError):
    """AptitudeQuestion model/bank is unavailable -> router returns 503."""


class UnknownCategory(ValueError):
    """Category cannot be mapped to quant/logical/verbal/technical -> router returns 422."""

MAX_BATCH = 6          # questions requested per LLM call (small = fewer rate-limit problems)
MAX_ROUNDS = 2         # generate -> validate -> top up, at most this many times
JD_CHAR_LIMIT = 1500   # keep the prompt short

_GEN_SYSTEM = (
    "You write high-quality multiple-choice aptitude questions for Indian campus placement tests. "
    "Every question must be self-contained text (no images, tables or figures), unambiguous, "
    "and have exactly one correct answer. Reply with JSON only."
)

_SECTION_HINTS = {
    "quant": "arithmetic, percentages, profit/loss, ratios, time-speed-distance, time & work, probability, data interpretation in text form",
    "logical": "series, syllogisms, seating arrangements, blood relations, coding-decoding, puzzles, analytical reasoning",
    "verbal": "grammar, error spotting, vocabulary, synonyms/antonyms, sentence completion, short comprehension (2-3 lines)",
    "technical": "topics that matter for the role: SQL queries, DBMS, data structures, algorithms, OOP, OS, networking, system design basics, and skills named in the job description",
}


def _build_prompt(category: str, section: str, count: int, difficulty: str,
                  role: Optional[str], jd_text: str) -> str:
    role_line = f"Target role: {role}\n" if role else ""
    jd_line = f"Job description (excerpt):\n{jd_text.strip()[:JD_CHAR_LIMIT]}\n\n" if jd_text and jd_text.strip() else ""
    return (
        f"Write {count} DIFFERENT multiple-choice questions.\n"
        f"Category: {category}\nDifficulty: {difficulty}\n"
        f"Suggested topics: {_SECTION_HINTS[section]}\n"
        f"{role_line}{jd_line}"
        "Rules:\n"
        "- Exactly 4 options per question, plain text, no 'A)' / 'B)' labels in the option text.\n"
        "- Exactly ONE option is correct. Wrong options must be plausible but clearly wrong.\n"
        "- Do not use 'all of the above', 'none of the above' or 'both A and B'.\n"
        "- Vary the sub-topics. Keep each question under 60 words.\n"
        f'- Set "category" to exactly "{category}" and "difficulty" to exactly "{difficulty}".\n'
        '- "correct_answer" must be the exact TEXT of the correct option.\n'
        '- "explanation": 2-3 sentences showing why the answer is correct.\n\n'
        'Return JSON: {"questions": [{"question": "...", "options": ["...","...","...","..."], '
        '"correct_answer": "...", "category": "...", "difficulty": "...", "explanation": "..."}]}'
    )


def generate_questions(
    category: str,
    count: int,
    difficulty: str = "Medium",
    role: Optional[str] = None,
    jd_text: str = "",
    existing_texts: Optional[Iterable[str]] = None,
) -> List[QuestionDraft]:
    """
    Generate up to `count` VALIDATED question drafts. Does not touch the database.
    May return fewer than `count` if the model keeps producing invalid questions.
    Raises LLMError if the LLM is unreachable.
    """
    section = section_key_for(category)
    if section is None:
        raise UnknownCategory(f"Unknown category '{category}'. Cannot map it to quant/logical/verbal/technical.")
    diff = normalize_difficulty(difficulty) or "Medium"

    seen: Set[str] = {normalize_text(t) for t in (existing_texts or [])}
    accepted: List[QuestionDraft] = []

    for round_no in range(1, MAX_ROUNDS + 1):
        need = count - len(accepted)
        if need <= 0:
            break
        ask = min(need + 1, MAX_BATCH)  # +1 spare because some get rejected
        prompt = _build_prompt(category, section, ask, diff, role, jd_text)
        data = generate_json(prompt, system=_GEN_SYSTEM, temperature=0.7)
        raw_list = data.get("questions", []) if isinstance(data, dict) else data
        if not isinstance(raw_list, list):
            logger.warning("Round %s: model returned no question list", round_no)
            continue

        candidates: List[QuestionDraft] = []
        for raw in raw_list:
            try:
                raw = dict(raw)
                raw["category"] = category            # stop label drift
                raw["difficulty"] = raw.get("difficulty") or diff
                raw["role_tags"] = [role] if role else []
                draft = QuestionDraft(**raw)
            except Exception as e:                    # malformed item
                logger.info("Skipping malformed question: %s", e)
                continue
            cleaned, problems = validate_draft(draft, section, diff)
            if problems:
                logger.info("Rule check failed (%s): %s", "; ".join(problems), draft.question[:60])
                continue
            key = normalize_text(cleaned.question)
            if key in seen:
                logger.info("Duplicate skipped: %s", cleaned.question[:60])
                continue
            seen.add(key)
            candidates.append(cleaned)

        if not candidates:
            continue

        # Blind-solve verification. If this call fails, LLMError propagates and NOTHING is kept.
        verdicts = verify_batch(candidates, category, diff)
        accepted.extend(c for c, ok in zip(candidates, verdicts) if ok)
        logger.info("Round %s: %s/%s passed verification (total %s/%s)",
                    round_no, sum(verdicts), len(candidates), len(accepted), count)

    return accepted[:count]


# ---------------------------------------------------------------------------
# Database-facing functions (need Member 1's AptitudeQuestion model)
# ---------------------------------------------------------------------------
def _question_model():
    try:
        from app.models.aptitude_question import AptitudeQuestion
        return AptitudeQuestion
    except ImportError as e:
        raise QuestionModelMissing(
            "AptitudeQuestion model not found. Member 1's question-bank branch must be merged first."
        ) from e

_DEFAULT_LABELS = {
    "quant": "Quantitative",
    "logical": "Logical Reasoning",
    "verbal": "Verbal Ability",
    "technical": "Technical",
}


def _resolve_category(db: Session, Q, category: str):
    """
    Returns (bank_rows, save_as).
    - Exact bank category (case-insensitive), e.g. 'sql' -> that category's rows, saved as the bank's own string.
    - Section key (quant/logical/verbal/technical) -> every bank row whose category maps to that section,
      generated rows saved under a proper label (never the raw key).
    - Anything else -> no bank rows, saved under the text as given.
    """
    raw = (category or "").strip()
    low = raw.lower()
    all_rows = db.query(Q).all()

    exact = [q for q in all_rows if (q.category or "").strip().lower() == low]
    if exact:
        return exact, exact[0].category.strip()

    if low in SECTION_KEYS:
        rows = [q for q in all_rows if section_key_for(q.category) == low]
        return rows, _DEFAULT_LABELS[low]

    return [], raw

def ensure_questions(
    db: Session,
    category: str,
    count: int,
    difficulty: Optional[str] = None,
    role: Optional[str] = None,
    jd_text: str = "",
):
    """
    Return `count` question rows for the category. Uses the curated bank first and only
    generates the shortfall with the LLM. Generated questions are saved only after validation.
    If the LLM is unavailable, returns whatever the bank has (possibly fewer than `count`).
    """
    Q = _question_model()
    diff = normalize_difficulty(difficulty) if difficulty else None

    in_category, save_as = _resolve_category(db, Q, category)
    if not in_category and section_key_for(save_as) is None:
        raise UnknownCategory(f"Unknown category '{category}'.")
    pool = [q for q in in_category if not diff or (q.difficulty or "").lower() == diff.lower()]

    def role_match(q) -> int:
        tags = [str(t).lower() for t in (q.role_tags or [])]
        return 0 if role and role.lower() in tags else 1

    random.shuffle(pool)
    pool.sort(key=role_match)  # role-tagged first, random within each group
    if len(pool) >= count:
        return pool[:count]

    shortfall = count - len(pool)
    if not is_configured():
        logger.warning("Bank has %s/%s questions and LLM is not configured.", len(pool), count)
        return pool

    try:
        drafts = generate_questions(
            save_as, shortfall, diff or "Medium", role, jd_text,
            existing_texts=[q.question for q in in_category],
        )
    except LLMError as e:
        logger.warning("LLM generation failed, returning bank questions only: %s", e)
        return pool

    new_rows = []
    for d in drafts:
        row = Q(
            question=d.question,
            options=d.options,
            correct_answer=d.correct_answer,
            category=save_as,
            difficulty=d.difficulty,
            role_tags=d.role_tags,
            explanation=d.explanation,
        )
        if hasattr(Q, "source"):
            row.source = "generated"
        if hasattr(Q, "is_validated"):
            row.is_validated = True
        db.add(row)
        new_rows.append(row)

    if new_rows:
        db.flush()  # assigns ids so metadata can reference them
        for r in new_rows:
            # Guard against duplicate meta records (e.g. when SQLite reuses a
            # previously deleted question's ID — the meta row may still exist).
            existing_meta = db.query(GeneratedQuestionMeta).filter_by(question_id=r.id).first()
            if not existing_meta:
                db.add(GeneratedQuestionMeta(question_id=r.id, source="llm", is_validated=True))
        try:
            db.commit()
        except Exception as e:
            logger.warning("Meta insert failed, rolling back meta only: %s", e)
            db.rollback()
            db.commit()  # commit the question rows without meta
        for r in new_rows:
            db.refresh(r)
    return pool + new_rows


def get_or_generate_explanation(db: Session, question_row) -> str:
    """Return the stored explanation, or generate one with the LLM and cache it in the row."""
    if question_row.explanation and question_row.explanation.strip():
        return question_row.explanation

    options = "\n".join(f"- {o}" for o in (question_row.options or []))
    prompt = (
        f"Question: {question_row.question}\nOptions:\n{options}\n"
        f"Correct answer: {question_row.correct_answer}\n\n"
        "Explain in 2-4 short sentences why the correct answer is right (show the key step or rule). "
        "If helpful, say briefly why a tempting wrong option fails. Plain text, no markdown."
    )
    try:
        text = generate_text(prompt, system="You are a clear, concise aptitude tutor.", temperature=0.3).strip()
    except LLMError as e:
        logger.warning("Explanation generation failed: %s", e)
        return f"Correct answer: {question_row.correct_answer}"  # fallback, not saved

    if len(text) < 15:
        return f"Correct answer: {question_row.correct_answer}"
    question_row.explanation = text
    db.commit()
    return text
