"""
Tests: Resume Parser — Member 3
Tests file validation, PDF extraction, DOCX extraction, and error cases.
"""
import io
import pytest


# ─── helpers ────────────────────────────────────────────────────────────────

def _make_minimal_pdf() -> bytes:
    """Create a minimal valid single-page PDF in memory using PyMuPDF."""
    import fitz
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 100), "John Doe\njohndoe@example.com\nPython Developer")
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def _make_minimal_docx(text: str = "Jane Smith\njane@example.com\nSoftware Engineer") -> bytes:
    """Create a minimal valid DOCX in memory using python-docx."""
    from docx import Document
    doc = Document()
    for line in text.split("\n"):
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


# ─── imports ─────────────────────────────────────────────────────────────────

from app.services.resume_parser import (
    parse_resume, PDFParser, DOCXParser, ResumeParseError,
    MAX_FILE_SIZE_BYTES, ALLOWED_EXTENSIONS,
)


# ─── File validation tests ───────────────────────────────────────────────────

class TestFileValidation:
    def test_empty_file_raises(self):
        with pytest.raises(ResumeParseError, match="empty"):
            parse_resume("resume.pdf", b"")

    def test_no_extension_raises(self):
        with pytest.raises(ResumeParseError, match="no extension"):
            parse_resume("resume", b"data")

    def test_unsupported_extension_raises(self):
        with pytest.raises(ResumeParseError, match="not supported"):
            parse_resume("resume.doc", b"data")

    def test_unknown_extension_raises(self):
        with pytest.raises(ResumeParseError, match="Unsupported file type"):
            parse_resume("resume.txt", b"data")

    def test_file_too_large_raises(self):
        big_content = b"x" * (MAX_FILE_SIZE_BYTES + 1)
        with pytest.raises(ResumeParseError, match="exceeds the maximum"):
            parse_resume("resume.pdf", big_content)

    def test_no_filename_raises(self):
        with pytest.raises(ResumeParseError, match="No filename"):
            parse_resume("", b"data")


# ─── PDF extraction tests ────────────────────────────────────────────────────

class TestPDFParser:
    def test_valid_pdf_extraction(self):
        pdf_bytes = _make_minimal_pdf()
        text, fmt = parse_resume("resume.pdf", pdf_bytes)
        assert fmt == "pdf"
        assert "John Doe" in text or "johndoe@example.com" in text

    def test_corrupted_pdf_raises(self):
        with pytest.raises(ResumeParseError, match="Corrupted"):
            PDFParser.extract(b"not a pdf at all")

    def test_pdf_case_insensitive_extension(self):
        """Upper-case .PDF should also be accepted."""
        pdf_bytes = _make_minimal_pdf()
        text, fmt = parse_resume("RESUME.PDF", pdf_bytes)
        assert fmt == "pdf"


# ─── DOCX extraction tests ───────────────────────────────────────────────────

class TestDOCXParser:
    def test_valid_docx_extraction(self):
        docx_bytes = _make_minimal_docx("Jane Smith\njane@example.com\nSkills: Python, SQL")
        text, fmt = parse_resume("resume.docx", docx_bytes)
        assert fmt == "docx"
        assert "Jane Smith" in text

    def test_docx_table_content_extracted(self):
        """Skills in a table column should be extracted."""
        from docx import Document
        doc = Document()
        table = doc.add_table(rows=1, cols=2)
        table.rows[0].cells[0].text = "Python"
        table.rows[0].cells[1].text = "FastAPI"
        buf = io.BytesIO()
        doc.save(buf)
        docx_bytes = buf.getvalue()
        text, _ = parse_resume("resume.docx", docx_bytes)
        assert "Python" in text

    def test_corrupted_docx_raises(self):
        with pytest.raises(ResumeParseError, match="Corrupted"):
            DOCXParser.extract(b"not a docx file")

    def test_empty_docx_raises(self):
        """A DOCX with no text content should raise."""
        from docx import Document
        doc = Document()
        buf = io.BytesIO()
        doc.save(buf)
        docx_bytes = buf.getvalue()
        with pytest.raises(ResumeParseError, match="No text"):
            DOCXParser.extract(docx_bytes)

