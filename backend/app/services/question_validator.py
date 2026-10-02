"""
Validation for LLM-generated aptitude questions.

Two layers:
  1. validate_draft()  - cheap, deterministic structural checks (+ cleans labels like "A) ")
  2. verify_batch()    - one LLM call that solves each question blind and judges category/difficulty

A generated question is saved only if BOTH layers pass.
"""
import logging
import re
from typing import List, Optional, Tuple

from app.schemas.aptitude_questions import (
    QuestionDraft,
    normalize_difficulty,
    section_key_for,
)
from app.services.llm_service import LLMError, generate_json

logger = logging.getLogger(__name__)

_LABEL_PREFIX = re.compile(r"^\s*\(?[A-Da-d][\.\):]\s+")
_BAD_OPTION = re.compile(
    r"(all of the above|none of the above|both [a-d] and [a-d]|[a-d] and [a-d] both)", re.IGNORECASE
)


def _strip_label(text: str) -> str:
    """'A) Tree' / 'b. Tree' -> 'Tree'."""
    return _LABEL_PREFIX.sub("", text or "")


def _squash(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()


def normalize_text(text: str) -> str:
    """Lowercase, no punctuation/extra spaces. Used for duplicate detection."""
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


# ---------------------------------------------------------------------------
# Layer 1: structural checks
# ---------------------------------------------------------------------------
def validate_draft(
    draft: QuestionDraft,
    expected_section: str,
    expected_difficulty: Optional[str] = None,
    require_explanation: bool = True,
) -> Tuple[Optional[QuestionDraft], List[str]]:
    """
    Returns (cleaned_draft, problems). cleaned_draft is None when problems is non-empty.
    """
    problems: List[str] = []

    question = _squash(draft.question)
    if len(question) < 15:
        problems.append("question text is too short")
    if len(question) > 700:
        problems.append("question text is too long")

    options = [_squash(_strip_label(o)) for o in (draft.options or [])]
    if len(options) != 4:
        problems.append(f"needs exactly 4 options, got {len(options)}")
    if any(not o for o in options):
        problems.append("an option is empty")
    if any(len(o) > 200 for o in options):
        problems.append("an option is too long")
    normalized = [normalize_text(o) for o in options]
    if len(set(normalized)) != len(normalized):
        problems.append("duplicate options")
    if any(_BAD_OPTION.search(o) for o in options):
        problems.append("options must not use 'all/none of the above' or 'both A and B'")

    # Exactly one option must equal correct_answer (also accept a bare letter A-D)
    raw_answer = (draft.correct_answer or "").strip()
    answer = _squash(_strip_label(raw_answer))
    matches = [i for i, o in enumerate(options) if normalize_text(o) == normalize_text(answer)]
    if not matches and re.fullmatch(r"[A-Da-d]", raw_answer) and len(options) == 4:
        matches = [ord(raw_answer.upper()) - ord("A")]
    if len(matches) != 1:
        problems.append("correct_answer must match exactly one option")

    if section_key_for(draft.category) != expected_section:
        problems.append(f"category '{draft.category}' does not map to section '{expected_section}'")

    difficulty = normalize_difficulty(draft.difficulty)
    if difficulty is None:
        problems.append(f"invalid difficulty '{draft.difficulty}'")
    elif expected_difficulty and difficulty != expected_difficulty:
        problems.append(f"difficulty '{difficulty}' != requested '{expected_difficulty}'")

    explanation = _squash(draft.explanation or "")
    if require_explanation and len(explanation) < 15:
        problems.append("missing or too-short explanation")

    if problems:
        return None, problems

    cleaned = QuestionDraft(
        question=question,
        options=options,
        correct_answer=options[matches[0]],  # exact option text
        category=draft.category.strip(),
        difficulty=difficulty,
        role_tags=draft.role_tags or [],
        explanation=explanation or None,
    )
    return cleaned, []


# ---------------------------------------------------------------------------
# Layer 2: blind-solve verification with the LLM
# ---------------------------------------------------------------------------
_VERIFY_SYSTEM = (
    "You are a strict reviewer of placement-exam aptitude questions. "
    "You solve each question yourself, independently, and judge its quality. "
    "Reply with JSON only."
)


def verify_batch(drafts: List[QuestionDraft], category: str, difficulty: str) -> List[bool]:
    """
    Solve each question blind (answer key hidden) and judge category/difficulty fit.
    Returns one bool per draft: True = passes. Raises LLMError if the call fails
    (the caller must then save NOTHING).
    """
    if not drafts:
        return []

    blocks = []
    for i, d in enumerate(drafts, start=1):
        opts = "\n".join(f"  {chr(64 + j)}) {o}" for j, o in enumerate(d.options, start=1))
        blocks.append(f"Question {i}: {d.question}\n{opts}")

    prompt = (
        f"Target category: {category}\nTarget difficulty: {difficulty}\n\n"
        + "\n\n".join(blocks)
        + "\n\nFor EACH question:\n"
        "1. Solve it yourself and choose the single correct option letter (A-D).\n"
        '2. Set "ambiguous" to true if zero or more than one option could be correct, or the question is unclear.\n'
        f'3. Set "fits_category" to true only if it genuinely belongs to the category "{category}".\n'
        f'4. Set "fits_difficulty" to true only if the difficulty is reasonable for "{difficulty}" '
        "(Easy = one simple step, Medium = a few steps, Hard = multi-step or tricky).\n\n"
        'Return JSON: {"results": [{"id": 1, "choice": "B", "ambiguous": false, '
        '"fits_category": true, "fits_difficulty": true}, ...]}'
    )

    data = generate_json(prompt, system=_VERIFY_SYSTEM, temperature=0.0)
    results = data.get("results", []) if isinstance(data, dict) else data
    by_id = {}
    for r in results if isinstance(results, list) else []:
        try:
            by_id[int(r.get("id"))] = r
        except (TypeError, ValueError, AttributeError):
            continue

    verdicts: List[bool] = []
    for i, d in enumerate(drafts, start=1):
        r = by_id.get(i)
        if not r:
            verdicts.append(False)
            continue
        choice = str(r.get("choice", "")).strip().upper()[:1]
        chosen_idx = ord(choice) - ord("A") if choice else -1
        correct_idx = d.options.index(d.correct_answer)
        ok = (
            chosen_idx == correct_idx
            and not r.get("ambiguous", True)
            and bool(r.get("fits_category", False))
            and bool(r.get("fits_difficulty", False))
        )
        if not ok:
            logger.info("Verifier rejected question %s: %s", i, d.question[:70])
        verdicts.append(ok)
    return verdicts