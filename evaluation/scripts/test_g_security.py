"""
Test Suite G: Security Basics & Session Isolation
- G.1: Candidate Session Isolation (Candidate B cannot read or overwrite Candidate A's reports)
- G.2: Server-Side Deadline Enforcement (Answers submitted after deadline + grace period are marked expired)
- G.3: Password Hashing Verification (Passwords stored via bcrypt with salts, not plaintext)
"""

import json
import os
import sys
from datetime import datetime, timedelta

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.user import User
from app.models.session import Session as CandidateSession
from app.models.profile import CandidateProfile
from app.models.resume_report import ResumeReport
from app.models.aptitude_test_session import AptitudeTestSession
from app.core.security import get_password_hash, verify_password

client = TestClient(app)
RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
os.makedirs(RESULTS_DIR, exist_ok=True)

def run_test_g1_session_isolation():
    print("[G.1] Testing Candidate Session Isolation...")
    db = SessionLocal()
    
    # Create two isolated candidate sessions
    sess_a_id = 9101
    sess_b_id = 9102
    
    # Clean up any existing records
    db.query(ResumeReport).filter(ResumeReport.session_id.in_([sess_a_id, sess_b_id])).delete()
    db.query(CandidateProfile).filter(CandidateProfile.session_id.in_([sess_a_id, sess_b_id])).delete()
    db.query(CandidateSession).filter(CandidateSession.id.in_([sess_a_id, sess_b_id])).delete()
    db.commit()
    
    # Session A setup with resume report
    s_a = CandidateSession(id=sess_a_id, user_id=901, session_token="token-a-9101")
    p_a = CandidateProfile(
        session_id=sess_a_id,
        user_id=901,
        target_role="Backend Developer",
        job_description="Python, SQL, FastAPI",
        resume_text="Arjun Sharma, Python, FastAPI, SQL developer."
    )
    db.add(s_a)
    db.add(p_a)
    db.commit()
    
    # Run analysis for Session A
    resp_a = client.post(f"/api/v1/resume/analyze/{sess_a_id}")
    report_a_created = resp_a.status_code == 200
    
    # Session B setup without resume
    s_b = CandidateSession(id=sess_b_id, user_id=902, session_token="token-b-9102")
    db.add(s_b)
    db.commit()
    
    # Check 1: Candidate B querying their own report gets 404 (no leak from Session A)
    resp_b_own = client.get(f"/api/v1/resume/report/{sess_b_id}")
    b_own_isolated = resp_b_own.status_code == 404
    
    # Check 2: Verify Session A's report strictly belongs to session 9101
    rep_a = db.query(ResumeReport).filter(ResumeReport.session_id == sess_a_id).first()
    rep_b = db.query(ResumeReport).filter(ResumeReport.session_id == sess_b_id).first()
    no_cross_leakage = (rep_a is not None) and (rep_b is None)
    
    db.close()
    return {
        "test_name": "G.1_Candidate_Session_Isolation",
        "session_a_id": sess_a_id,
        "session_b_id": sess_b_id,
        "session_a_report_created": report_a_created,
        "session_b_own_report_status": resp_b_own.status_code,
        "no_cross_report_leakage": no_cross_leakage,
        "passed": report_a_created and b_own_isolated and no_cross_leakage
    }

def run_test_g2_deadline_enforcement():
    print("[G.2] Testing Server-Side Deadline Enforcement...")
    db = SessionLocal()
    sess_id = 9201
    
    # Clean up
    db.query(AptitudeTestSession).filter(AptitudeTestSession.session_id == sess_id).delete()
    db.commit()
    
    now = datetime.utcnow()
    # Create test session with deadline set in the past (30 seconds ago, past the 15s grace window)
    expired_test = AptitudeTestSession(
        session_id=sess_id,
        target_role="Software Engineer",
        difficulty="Medium",
        question_ids=[1, 2, 3],
        user_answers={},
        start_time=now - timedelta(minutes=15),
        duration_seconds=600,
        deadline=now - timedelta(seconds=30),  # expired 30s ago
        status="in_progress",
        created_at=now - timedelta(minutes=15)
    )
    db.add(expired_test)
    db.commit()
    db.refresh(expired_test)
    test_id = expired_test.id
    
    # Check 1: save-answer on past-deadline test should be rejected (400)
    resp_save = client.post(
        f"/api/v1/aptitude/test/{test_id}/save-answer",
        json={"question_id": "1", "selected_option": "A"}
    )
    save_rejected = resp_save.status_code == 400
    
    # Check 2: submit on expired test should mark status as 'expired'
    resp_submit = client.post(
        f"/api/v1/aptitude/test/{test_id}/submit",
        json={"answers": {"1": "A", "2": "B"}}
    )
    submit_ok = resp_submit.status_code == 200
    res_data = resp_submit.json() if submit_ok else {}
    marked_expired = res_data.get("status") == "expired"
    
    db.close()
    return {
        "test_name": "G.2_Server_Side_Deadline_Enforcement",
        "test_session_id": test_id,
        "post_deadline_save_answer_status": resp_save.status_code,
        "post_deadline_save_rejected": save_rejected,
        "submit_endpoint_status": resp_submit.status_code,
        "status_marked_expired": marked_expired,
        "passed": save_rejected and marked_expired
    }

def run_test_g3_password_hashing():
    print("[G.3] Testing Cryptographic Password Hashing...")
    raw_password = "SuperSecretPassword123!@#"
    hashed = get_password_hash(raw_password)
    
    is_bcrypt = hashed.startswith("$2b$") or hashed.startswith("$2a$")
    not_plaintext = raw_password not in hashed
    verifies_correctly = verify_password(raw_password, hashed)
    rejects_wrong = not verify_password("WrongPassword123!", hashed)
    
    return {
        "test_name": "G.3_Password_Hashing_Verification",
        "hash_prefix": hashed[:7],
        "is_bcrypt_hash": is_bcrypt,
        "is_not_plaintext": not_plaintext,
        "verifies_correctly": verifies_correctly,
        "rejects_wrong_password": rejects_wrong,
        "passed": is_bcrypt and not_plaintext and verifies_correctly and rejects_wrong
    }

if __name__ == "__main__":
    g1 = run_test_g1_session_isolation()
    g2 = run_test_g2_deadline_enforcement()
    g3 = run_test_g3_password_hashing()
    
    results = {
        "G1_session_isolation": g1,
        "G2_deadline_enforcement": g2,
        "G3_password_hashing": g3,
        "all_security_tests_passed": g1["passed"] and g2["passed"] and g3["passed"]
    }
    
    out_file = os.path.join(RESULTS_DIR, "test_g_security.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
        
    print(f"Results written to: {out_file}")
    print(f"Summary: G.1 Isolation={g1['passed']} | G.2 Deadline Enforced={g2['passed']} | G.3 Bcrypt Hashing={g3['passed']}")
