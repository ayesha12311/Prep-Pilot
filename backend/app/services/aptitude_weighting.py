import re
from typing import Dict

SECTIONS = ("quant", "logical", "verbal", "technical")

# Prefix-matched keywords (word start), grouped by the section they push up.
_RULES = {
    "technical": ["sql", "database", "backend", "api", "system design", "python", "java",
                  "react", "django", "fastapi", "docker", "kubernetes", "aws", "microservice",
                  "data structure", "algorithm", "devops", "software", "developer", "engineer",
                  "machine learning", "cloud", "frontend", "full stack"],
    "quant": ["analyst", "finance", "financial", "accounting", "statistic", "excel",
              "analytics", "quantitative", "audit", "budget", "forecast", "actuar"],
    "logical": ["consult", "case study", "strategy", "problem solving", "reasoning",
                "product manager", "operations", "research", "business"],
    "verbal": ["communication", "writing", "content", "customer", "sales", "marketing",
               "client", "stakeholder", "presentation", "hr", "editor", "support"],
}


def _hits(text: str, keywords) -> int:
    t = (text or "").lower()
    return sum(1 for k in keywords if re.search(r"\b" + re.escape(k), t))


def weights_for(role: str, jd_text: str) -> Dict[str, float]:
    """Return {quant, logical, verbal, technical} summing to 1.0.
    Role-title hits count 3x, JD hits 1x. Every section keeps a floor weight."""
    raw = {}
    for sec in SECTIONS:
        score = 3 * _hits(role, _RULES[sec]) + _hits(jd_text, _RULES[sec])
        raw[sec] = 1 + min(score, 10)
    total = sum(raw.values())
    return {s: round(raw[s] / total, 3) for s in SECTIONS}


def split_counts(weights: Dict[str, float], total: int = 20, min_per_section: int = 2) -> Dict[str, int]:
    """Turn weights into integer question counts summing to `total` (largest remainder)."""
    counts = {s: min_per_section for s in SECTIONS}
    remaining = total - min_per_section * len(SECTIONS)
    ideal = {s: weights[s] * remaining for s in SECTIONS}
    for s in SECTIONS:
        counts[s] += int(ideal[s])
    left = total - sum(counts.values())
    for s in sorted(SECTIONS, key=lambda x: ideal[x] - int(ideal[x]), reverse=True)[:left]:
        counts[s] += 1
    return counts
