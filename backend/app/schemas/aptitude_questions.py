"""
Contract between the LLM layer (Member 4) and the question bank (Member 1).

Field names mirror Member 1's AptitudeQuestion model exactly:
    question, options (list[str]), correct_answer (the option TEXT), category (free text),
    difficulty (Easy/Medium/Hard), role_tags, explanation.

The project-wide section keys (quant / logical / verbal / technical) are derived from the
free-text category with section_key_for().
"""
from typing import List, Optional

from pydantic import BaseModel

SECTION_KEYS: List[str] = ["quant", "logical", "verbal", "technical"]
DIFFICULTIES: List[str] = ["Easy", "Medium", "Hard"]

# Checked in this order, so "Verbal Reasoning" lands in verbal, not logical.
_SECTION_KEYWORDS = [
    ("verbal", ["verbal", "english", "grammar", "comprehension", "vocabulary", "synonym", "antonym"]),
    ("quant", ["quant", "numerical", "arithmetic", "math", "percentage", "profit", "ratio",
               "time and work", "speed", "interest", "data interpretation", "probability"]),
    ("technical", ["sql", "technical", "database", "dbms", "programming", "system design",
                   "operating system", "network", "data structure", "algorithm", "python",
                   "java", "oop", "api","react"]),
    ("logical", ["logic", "reasoning", "puzzle", "series", "syllogism", "analytical",
                 "seating", "blood relation", "coding-decoding", "direction"]),
]


def section_key_for(category: str) -> Optional[str]:
    """Map a free-text category ('Quantitative', 'SQL', ...) to quant/logical/verbal/technical.
    Returns None if the category is not recognised."""
    c = (category or "").strip().lower()
    if c in SECTION_KEYS:
        return c
    for key, words in _SECTION_KEYWORDS:
        if any(w in c for w in words):
            return key
    return None


def normalize_difficulty(value: str) -> Optional[str]:
    """'easy' / ' MEDIUM ' -> 'Easy' / 'Medium'. None if not a valid difficulty."""
    v = (value or "").strip().capitalize()
    return v if v in DIFFICULTIES else None


class QuestionDraft(BaseModel):
    """An LLM-generated question BEFORE validation. Same shape as Member 1's AptitudeQuestionCreate."""
    question: str
    options: List[str]
    correct_answer: str
    category: str
    difficulty: str = "Medium"
    role_tags: List[str] = []
    explanation: Optional[str] = None


class AnswerRecord(BaseModel):
    """One answered question from a past attempt (what I need from Member 3's stored attempts)."""
    question_id: int
    category: str                      # raw category text, e.g. "SQL"
    difficulty: str = "Medium"
    is_correct: bool
    time_taken_seconds: Optional[int] = None