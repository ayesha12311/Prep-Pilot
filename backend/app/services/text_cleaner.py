"""
Text Cleaner — Member 3: Resume Parsing + ATS Scoring
=======================================================
Normalises raw extracted resume text without destroying section boundaries
or meaningful content.

Pipeline:
    raw PDF/DOCX text
    → remove null bytes / control characters
    → fix common PDF extraction artifacts
    → normalise whitespace within lines
    → collapse excessive blank lines
    → strip trailing whitespace
    → return cleaned text
"""

import re


# Characters that commonly appear as PDF extraction artifacts
_ARTIFACT_PATTERNS = [
    (r'\x00', ''),             # null bytes
    (r'\r\n', '\n'),           # Windows line endings → Unix
    (r'\r', '\n'),             # old Mac line endings → Unix
    (r'[^\x09\x0A\x20-\x7E\u00A0-\uFFFF]', ' '),  # non-printable (keep tab, newline, printable Unicode)
    (r'\t', ' '),              # tabs → space (tabs break section detection)
    (r'[ ]{2,}', ' '),         # multiple spaces → single space (within a line)
]

# Compile once at module load
_COMPILED_ARTIFACTS = [
    (re.compile(pat), repl) for pat, repl in _ARTIFACT_PATTERNS
]


def clean_resume_text(raw_text: str) -> str:
    """
    Cleans and normalises extracted resume text.

    Preserves:
    - Section boundary newlines
    - Meaningful punctuation
    - Unicode characters (names, accented letters)

    Removes / normalises:
    - Null bytes and control characters
    - Windows/old-Mac line endings
    - Multiple consecutive spaces within a line
    - More than 2 consecutive blank lines
    - Leading/trailing whitespace per line

    Args:
        raw_text: Raw text as returned by PDFParser or DOCXParser.

    Returns:
        Normalised text string.
    """
    if not raw_text:
        return ""

    # Keep a tab-separated internship attribution on its own line, like PDF extraction.
    text = re.sub(r"\t[ ]*(?=[^\n\t]*\binternship,\s+\w+\s+\d{4})", "\n", raw_text, flags=re.I)

    # Apply artifact removal patterns
    for pattern, replacement in _COMPILED_ARTIFACTS:
        text = pattern.sub(replacement, text)

    # PDFs may put list markers and the year of a month/year pair on their own lines.
    text = re.sub(r"(?im)\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?)"
                  r"(?:\s*/\s*|[ ]*\n\s*)(?=(?:19|20)\d{2}\b)", r"\1 ", text)
    text = re.sub(r"(?m)^[ \u00b7\u2022\u25cf\u25aa]+(?=\n)",
                  lambda m: "\u2022" if m[0].strip() else "", text)
    text = re.sub(r"(?m)^\u2022\n[ ]*(?=\S)", "\u2022 ", text)

    # Normalise lines: strip trailing whitespace from each line
    lines = [line.rstrip() for line in text.split('\n')]

    # Collapse runs of more than 1 consecutive blank line → at most 1
    cleaned_lines: list[str] = []
    consecutive_blank = 0
    for line in lines:
        if line.strip() == '':
            consecutive_blank += 1
            if consecutive_blank <= 1:
                cleaned_lines.append('')
        else:
            consecutive_blank = 0
            cleaned_lines.append(line)

    cleaned = '\n'.join(cleaned_lines).strip()
    return cleaned


def clean_jd_text(raw_jd: str) -> str:
    """
    Cleans job description text using the same normalisation pipeline.
    Kept as a separate entry point for clarity (JDs may come from web paste
    with extra HTML artifacts in future).
    """
    return clean_resume_text(raw_jd)

