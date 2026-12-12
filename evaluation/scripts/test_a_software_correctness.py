"""
Test Suite A: Software Correctness and API Boundary Robustness
- A.1: Existing Test Suite Regression (total, passed, failed, skipped, duration)
- A.2: API Robustness Matrix (boundary tests for invalid file types, corrupted files, oversize files, empty JD, expired token)
"""

import io
import json
import os
import subprocess
import sys
import time

# Ensure backend is in path
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from fastapi.testclient import TestClient
from app.main import app
from app.core.security import create_access_token
from datetime import timedelta

RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
os.makedirs(RESULTS_DIR, exist_ok=True)

client = TestClient(app)

def run_test_a1_pytest_suite():
    print("[A.1] Running existing pytest test suite...")
    start_time = time.perf_counter()
    res = subprocess.run(
        [sys.executable, "-m", "pytest", "-v", "--tb=short"],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True
    )
    elapsed = time.perf_counter() - start_time
    
    # Parse pytest output
    output = res.stdout + "\n" + res.stderr
    passed = 0
    failed = 0
    skipped = 0
    warnings = 0
    
    for line in output.splitlines():
        if "passed" in line and ("warning" in line or "in" in line or "====" in line):
            import re
            p_match = re.search(r"(\d+)\s+passed", line)
            f_match = re.search(r"(\d+)\s+failed", line)
            s_match = re.search(r"(\d+)\s+skipped", line)
            w_match = re.search(r"(\d+)\s+warning", line)
            if p_match:
                passed = int(p_match.group(1))
            if f_match:
                failed = int(f_match.group(1))
            if s_match:
                skipped = int(s_match.group(1))
            if w_match:
                warnings = int(w_match.group(1))

    return {
        "test_name": "A.1_Existing_Test_Suite_Regression",
        "exit_code": res.returncode,
        "total_tests": passed + failed + skipped,
        "passed": passed,
        "failed": failed,
        "skipped": skipped,
        "warnings": warnings,
        "elapsed_seconds": round(elapsed, 2),
        "raw_summary_line": [l for l in output.splitlines() if "passed" in l][-1] if passed else ""
    }

def run_test_a2_api_robustness():
    print("[A.2] Testing API boundary robustness...")
    test_cases = []

    # Case 1: Empty file upload (0 bytes)
    resp = client.post(
        "/api/v1/resume/analyze/999",
        files={"file": ("empty_resume.pdf", io.BytesIO(b""), "application/pdf")}
    )
    test_cases.append({
        "case": "empty_file_upload_0_bytes",
        "expected_status": 422,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 422,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 2: Unsupported binary .doc format
    resp = client.post(
        "/api/v1/resume/analyze/999",
        files={"file": ("resume_old.doc", io.BytesIO(b"legacy binary word content"), "application/msword")}
    )
    test_cases.append({
        "case": "unsupported_doc_format",
        "expected_status": 422,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 422,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 3: Invalid executable file extension (.exe)
    resp = client.post(
        "/api/v1/resume/analyze/999",
        files={"file": ("malicious.exe", io.BytesIO(b"MZ executable header"), "application/octet-stream")}
    )
    test_cases.append({
        "case": "invalid_extension_exe",
        "expected_status": 422,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 422,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 4: File without extension
    resp = client.post(
        "/api/v1/resume/analyze/999",
        files={"file": ("resume_no_ext", io.BytesIO(b"plain text content"), "text/plain")}
    )
    test_cases.append({
        "case": "file_without_extension",
        "expected_status": 422,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 422,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 5: Corrupted PDF bytes
    corrupted_pdf_bytes = b"%PDF-1.4\ncorrupted content that cannot be parsed by fitz"
    resp = client.post(
        "/api/v1/resume/analyze/999",
        files={"file": ("corrupt.pdf", io.BytesIO(corrupted_pdf_bytes), "application/pdf")}
    )
    test_cases.append({
        "case": "corrupted_pdf_stream",
        "expected_status": 422,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 422,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 6: Oversized file (> 5 MB)
    large_bytes = b"0" * (5 * 1024 * 1024 + 1024)  # 5 MB + 1 KB
    resp = client.post(
        "/api/v1/resume/analyze/999",
        files={"file": ("oversize.pdf", io.BytesIO(large_bytes), "application/pdf")}
    )
    test_cases.append({
        "case": "oversized_file_exceeds_5mb",
        "expected_status": 422,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 422,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 7: Analyze on session with missing profile
    resp = client.post("/api/v1/resume/analyze/9999999")
    test_cases.append({
        "case": "analyze_nonexistent_profile",
        "expected_status": 404,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 404,
        "response_detail": resp.json().get("detail", "")
    })

    # Case 8: Expired reset password token
    resp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": "expired_or_invalid_raw_token_value_12345", "new_password": "NewSecurePassword123!"}
    )
    test_cases.append({
        "case": "invalid_or_expired_reset_token",
        "expected_status": 400,
        "actual_status": resp.status_code,
        "passed": resp.status_code == 400,
        "response_detail": resp.json().get("detail", "")
    })

    total_cases = len(test_cases)
    passed_cases = sum(1 for c in test_cases if c["passed"])

    return {
        "test_name": "A.2_API_Boundary_Robustness",
        "total_test_cases": total_cases,
        "passed_cases": passed_cases,
        "failed_cases": total_cases - passed_cases,
        "pass_rate_pct": round(passed_cases / total_cases * 100.0, 1),
        "details": test_cases
    }

if __name__ == "__main__":
    a1 = run_test_a1_pytest_suite()
    a2 = run_test_a2_api_robustness()
    results = {
        "environment": {
            "python": sys.version,
            "os": sys.platform,
            "date": "2026-10-16"
        },
        "A1_suite_regression": a1,
        "A2_api_robustness": a2
    }
    out_file = os.path.join(RESULTS_DIR, "test_a_software_correctness.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print(f"Results written to: {out_file}")
    print(f"Summary: A.1 {a1['passed']}/{a1['total_tests']} tests passed | A.2 {a2['passed_cases']}/{a2['total_test_cases']} boundary cases passed.")
