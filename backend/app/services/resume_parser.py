"""
Resume Parser — Member 3: Resume Parsing + ATS Scoring
=======================================================
Supports PDF (via PyMuPDF) and DOCX (via python-docx).
Old binary .doc format is NOT supported — returns a clear error.

Architecture:
    parse_resume(filename, content_bytes)
        → validates file
        → dispatches to PDFParser or DOCXParser
        → returns raw extracted text (str)

File limits are configurable via MAX_FILE_SIZE_BYTES and ALLOWED_EXTENSIONS.
"""

import io
import re
from typing import Tuple

# ---------------------------------------------------------------------------
# Configuration — centralised so Member 5 can adjust without hunting code
# ---------------------------------------------------------------------------
MAX_FILE_SIZE_BYTES: int = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS: tuple = (".pdf", ".docx")
# .doc (old binary Word) requires LibreOffice or win32com which are not in
# requirements.txt and are not available on all platforms.  We deliberately
# exclude it and document the limitation rather than silently fail.
UNSUPPORTED_EXTENSIONS: tuple = (".doc",)


class ResumeParseError(ValueError):
    """Raised when a resume file cannot be parsed."""
    pass


# ---------------------------------------------------------------------------
# Individual parsers
# ---------------------------------------------------------------------------

class PDFParser:
    """Extracts text from PDF using PyMuPDF (fitz)."""

    @staticmethod
    def extract(content_bytes: bytes) -> str:
        try:
            import fitz  # PyMuPDF
        except ImportError:
            raise ResumeParseError(
                "PyMuPDF (fitz) is not installed. Run: pip install pymupdf"
            )

        try:
            doc = fitz.open(stream=content_bytes, filetype="pdf")
        except Exception as exc:
            raise ResumeParseError(f"Corrupted or unreadable PDF: {exc}") from exc

        if doc.page_count == 0:
            raise ResumeParseError("PDF has no pages — possibly an empty or corrupted file.")

        pages_text = []
        for page_num in range(doc.page_count):
            try:
                page = doc.load_page(page_num)
                pages_text.append(page.get_text())
            except Exception:
                # Skip unreadable pages but don't abort entirely
                continue

        doc.close()
        raw_text = "\n".join(pages_text)

        if not raw_text.strip():
            raise ResumeParseError(
                "No text could be extracted from the PDF. "
                "The file may be image-only (scanned) or encrypted."
            )

        return raw_text


class DOCXParser:
    """Extracts text from DOCX using python-docx."""

    @staticmethod
    def extract(content_bytes: bytes) -> str:
        try:
            from docx import Document
        except ImportError:
            raise ResumeParseError(
                "python-docx is not installed. Run: pip install python-docx"
            )

        try:
            doc = Document(io.BytesIO(content_bytes))
        except Exception as exc:
            raise ResumeParseError(f"Corrupted or unreadable DOCX: {exc}") from exc

        parts: list[str] = []

        # Main document paragraphs
        for para in doc.paragraphs:
            text = para.text.strip()
            if text:
                parts.append(text)

        # Text inside tables (common in resume templates)
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    cell_text = cell.text.strip()
                    if cell_text and cell_text not in parts:
                        parts.append(cell_text)

        raw_text = "\n".join(parts)

        if not raw_text.strip():
            raise ResumeParseError(
                "No text could be extracted from the DOCX file. "
                "The document may be empty or contain only images."
            )

        return raw_text


# ---------------------------------------------------------------------------
# File validation
# ---------------------------------------------------------------------------

def _validate_file(filename: str, content_bytes: bytes) -> str:
    """
    Validates the uploaded file.

    Returns:
        Lowercase file extension, e.g. ".pdf"

    Raises:
        ResumeParseError: with a human-readable message for any validation failure.
    """
    if not filename:
        raise ResumeParseError("No filename provided.")

    # Normalise extension
    dot_idx = filename.rfind(".")
    if dot_idx == -1:
        raise ResumeParseError(
            "File has no extension. Only .pdf and .docx files are supported."
        )
    ext = filename[dot_idx:].lower()

    if ext in UNSUPPORTED_EXTENSIONS:
        raise ResumeParseError(
            f"Old binary .doc format is not supported. "
            f"Please convert your document to .docx or .pdf and re-upload."
        )

    if ext not in ALLOWED_EXTENSIONS:
        raise ResumeParseError(
            f"Unsupported file type '{ext}'. Accepted formats: "
            + ", ".join(ALLOWED_EXTENSIONS)
        )

    if len(content_bytes) == 0:
        raise ResumeParseError("The uploaded file is empty (0 bytes).")

    if len(content_bytes) > MAX_FILE_SIZE_BYTES:
        size_mb = len(content_bytes) / (1024 * 1024)
        raise ResumeParseError(
            f"File size ({size_mb:.1f} MB) exceeds the maximum allowed size "
            f"({MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB)."
        )

    return ext


# ---------------------------------------------------------------------------
# Public factory function
# ---------------------------------------------------------------------------

def parse_resume(filename: str, content_bytes: bytes) -> Tuple[str, str]:
    """
    Public entry point for resume parsing.

    Args:
        filename:      Original filename including extension (e.g. "resume.pdf").
        content_bytes: Raw file bytes.

    Returns:
        Tuple of (raw_text: str, detected_format: str).
        raw_text is the full extracted plaintext from the resume.
        detected_format is "pdf" or "docx".

    Raises:
        ResumeParseError: on validation or extraction failure, with a
            human-readable message safe to return to the user.
    """
    ext = _validate_file(filename, content_bytes)

    if ext == ".pdf":
        raw_text = PDFParser.extract(content_bytes)
        return raw_text, "pdf"

    if ext == ".docx":
        raw_text = DOCXParser.extract(content_bytes)
        return raw_text, "docx"

    # Should not reach here after validation, but be explicit
    raise ResumeParseError(f"Unhandled extension: {ext}")

