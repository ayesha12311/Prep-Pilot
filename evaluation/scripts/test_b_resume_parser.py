"""
Test Suite B: Resume Parsing Robustness and Field Extraction Yield
- B.1: Parsing Robustness across document layout styles (Single-Col PDF, Two-Col PDF, Table-Based DOCX, Scanned Image PDF)
- B.2: Field Extraction Yield across core structured fields (Skills, Education, Experience, Projects, Certifications, Contact Info)
"""

import json
import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.services.resume_parser import parse_resume, ResumeParseError
from app.services.text_cleaner import clean_resume_text
from app.services.section_detector import detect_sections
from app.services.info_extractor import extract_all

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
os.makedirs(RESULTS_DIR, exist_ok=True)

FILES_TO_TEST = [
    {
        "filename": "resume_single_col.pdf",
        "layout_type": "Single-Column PDF",
        "description": "Standard linear single-column layout with clean digital text"
    },
    {
        "filename": "resume_two_col.pdf",
        "layout_type": "Two-Column PDF",
        "description": "Multi-column layout with sidebar skills/contact and main experience section"
    },
    {
        "filename": "resume_table_based.docx",
        "layout_type": "Table-Based DOCX",
        "description": "Word document with skills, experience, and projects organized in nested tables"
    },
    {
        "filename": "resume_scanned_image.pdf",
        "layout_type": "Scanned Image PDF",
        "description": "Image-only PDF without embedded OCR or digital text layer"
    }
]

def run_test_b_parsing_and_extraction():
    print("[B] Evaluating Resume Parsing and Extraction Yield...")
    results = []

    for item in FILES_TO_TEST:
        file_path = os.path.join(DATA_DIR, item["filename"])
        if not os.path.exists(file_path):
            print(f"File not found: {file_path}")
            continue

        with open(file_path, "rb") as f:
            content_bytes = f.read()

        file_size_bytes = len(content_bytes)
        parse_success = False
        error_message = None
        raw_text = ""
        detected_format = None
        extracted_data = {}

        try:
            raw_text, detected_format = parse_resume(item["filename"], content_bytes)
            parse_success = True
        except ResumeParseError as exc:
            parse_success = False
            error_message = str(exc)

        if parse_success:
            cleaned = clean_resume_text(raw_text)
            sections = detect_sections(cleaned)
            extracted = extract_all(cleaned, sections)

            extracted_data = {
                "detected_sections": list(sections.keys()),
                "section_count": len(sections),
                "skills_count": len(extracted["skills"]),
                "skills_sample": extracted["skills"][:8],
                "education_count": len(extracted["education"]),
                "education_entries": extracted["education"],
                "experience_count": len(extracted["experience"]),
                "experience_entries": extracted["experience"],
                "projects_count": len(extracted["projects"]),
                "projects_entries": extracted["projects"],
                "certifications_count": len(extracted["certifications"]),
                "certifications_entries": extracted["certifications"],
                "contact_info": extracted["contact_info"],
            }
        else:
            extracted_data = {
                "detected_sections": [],
                "section_count": 0,
                "skills_count": 0,
                "education_count": 0,
                "experience_count": 0,
                "projects_count": 0,
                "certifications_count": 0,
                "contact_info": {"email": None, "phone": None, "links": []}
            }

        # Calculate field extraction flags (Yield)
        field_yield = {
            "skills_extracted": extracted_data["skills_count"] > 0,
            "education_extracted": extracted_data["education_count"] > 0,
            "experience_extracted": extracted_data["experience_count"] > 0,
            "projects_extracted": extracted_data["projects_count"] > 0,
            "certifications_extracted": extracted_data["certifications_count"] > 0,
            "email_extracted": bool(extracted_data["contact_info"].get("email")),
            "phone_extracted": bool(extracted_data["contact_info"].get("phone")),
            "links_extracted": len(extracted_data["contact_info"].get("links", [])) > 0,
        }

        results.append({
            "filename": item["filename"],
            "layout_type": item["layout_type"],
            "description": item["description"],
            "file_size_bytes": file_size_bytes,
            "parse_success": parse_success,
            "error_message": error_message,
            "detected_format": detected_format,
            "extracted_text_char_count": len(raw_text),
            "field_yield": field_yield,
            "extracted_details": extracted_data
        })

    # Summary metrics across parseable documents
    parseable = [r for r in results if r["parse_success"]]
    summary = {
        "total_documents_tested": len(results),
        "successful_parses": len(parseable),
        "expected_rejections": sum(1 for r in results if not r["parse_success"] and "image-only" in (r["error_message"] or "").lower()),
        "field_yield_summary": {
            "skills_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["skills_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "education_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["education_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "experience_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["experience_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "projects_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["projects_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "certifications_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["certifications_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "email_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["email_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "phone_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["phone_extracted"]) / max(1, len(parseable)) * 100.0, 1),
            "links_yield_pct": round(sum(1 for r in parseable if r["field_yield"]["links_extracted"]) / max(1, len(parseable)) * 100.0, 1),
        }
    }

    output_payload = {
        "summary": summary,
        "document_results": results
    }

    out_file = os.path.join(RESULTS_DIR, "test_b_resume_parser.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(output_payload, f, indent=2)

    print(f"Results written to: {out_file}")
    for r in results:
        status_str = "SUCCESS" if r["parse_success"] else f"REJECTED ({r['error_message']})"
        print(f" - {r['layout_type']}: {status_str} | Chars: {r['extracted_text_char_count']}")

if __name__ == "__main__":
    run_test_b_parsing_and_extraction()
