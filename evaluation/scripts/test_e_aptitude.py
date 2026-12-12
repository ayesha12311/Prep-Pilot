"""
Test Suite E: Aptitude Module Evaluation
- E.1: Aptitude Selector JD-Keyword Weighting (quota distribution across diverse JDs)
- E.2: Question Bank Inventory Audit (database distribution by category, difficulty, role)
- E.3: LLM Generation & Two-Layer Self-Consistency Pass Rate (Layer 1 structural + Layer 2 blind solve)
- E.4: Export Sample for Human SME Answer Key Verification (to evaluation/human_labelling)
- E.5: Test Scoring Engine Correctness (boundary conditions: 100%, 0%, partial, unattempted)
"""

import csv
import json
import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.core.database import SessionLocal
from app.models.aptitude_question import AptitudeQuestion
from app.services.aptitude_weighting import weights_for, split_counts
from app.services.aptitude_service import AptitudeEvaluationService
from app.services.llm_question_service import generate_questions
from app.services.question_validator import validate_draft, verify_batch
from app.schemas.aptitude_questions import QuestionDraft, section_key_for

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
LABELLING_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "human_labelling"))
os.makedirs(RESULTS_DIR, exist_ok=True)
os.makedirs(LABELLING_DIR, exist_ok=True)

with open(os.path.join(DATA_DIR, "job_descriptions.json"), "r", encoding="utf-8") as f:
    JDS = json.load(f)

def run_test_e1_jd_weighting():
    print("[E.1] Evaluating JD Domain Weighting Shifts...")
    test_cases = [
        {"role": "Backend Engineer", "jd_key": "backend_engineer"},
        {"role": "Frontend Developer", "jd_key": "frontend_developer"},
        {"role": "Data Analyst", "jd_key": "data_analyst"},
        {"role": "Content Writer", "jd_key": "marketing_writer"}
    ]
    
    results = {}
    for tc in test_cases:
        role = tc["role"]
        jd_text = JDS[tc["jd_key"]]["text"]
        w = weights_for(role, jd_text)
        counts = split_counts(w, total=20, min_per_section=2)
        results[tc["role"]] = {
            "weights": w,
            "allocated_question_counts": counts,
            "total_questions": sum(counts.values()),
            "technical_share_pct": round(w["technical"] * 100.0, 1),
            "quant_share_pct": round(w["quant"] * 100.0, 1),
            "logical_share_pct": round(w["logical"] * 100.0, 1),
            "verbal_share_pct": round(w["verbal"] * 100.0, 1)
        }
    return {
        "test_name": "E.1_Aptitude_JD_Keyword_Weighting",
        "evaluations": results
    }

def run_test_e2_question_bank_audit():
    print("[E.2] Auditing Question Bank in Database...")
    db = SessionLocal()
    questions = db.query(AptitudeQuestion).all()
    total = len(questions)
    
    from collections import Counter
    categories = Counter(q.category for q in questions)
    difficulties = Counter(q.difficulty for q in questions)
    
    all_role_tags = []
    for q in questions:
        if q.role_tags:
            all_role_tags.extend(q.role_tags)
    role_counts = Counter(all_role_tags)
    
    db.close()
    return {
        "test_name": "E.2_Question_Bank_Inventory_Audit",
        "total_questions": total,
        "category_distribution": dict(categories),
        "difficulty_distribution": dict(difficulties),
        "top_role_tags": dict(role_counts.most_common(10))
    }

def run_test_e3_e4_llm_generation_and_verification():
    print("[E.3 & E.4] Testing LLM Generation and Self-Consistency Verification...")
    # Request questions across 4 core sections: quant, logical, verbal, technical
    categories_to_test = [
        {"cat": "Quantitative", "count": 5},
        {"cat": "Logical Reasoning", "count": 5},
        {"cat": "Verbal Ability", "count": 5},
        {"cat": "Technical", "count": 5}
    ]
    
    total_requested = sum(c["count"] for c in categories_to_test)
    accepted_drafts = []
    category_metrics = {}
    
    for c_info in categories_to_test:
        cat = c_info["cat"]
        cnt = c_info["count"]
        print(f" - Generating {cnt} questions for {cat} via LLM...")
        try:
            drafts = generate_questions(category=cat, count=cnt, difficulty="Medium")
            accepted_drafts.extend(drafts)
            category_metrics[cat] = {
                "requested": cnt,
                "accepted": len(drafts),
                "yield_pct": round(len(drafts) / cnt * 100.0, 1)
            }
        except Exception as exc:
            print(f"LLM generation failed for {cat}: {exc}")
            category_metrics[cat] = {
                "requested": cnt,
                "accepted": 0,
                "yield_pct": 0.0,
                "error": str(exc)
            }
            
    # Export human verification sheet for E.4 (marked Pending Human Labels)
    export_csv_path = os.path.join(LABELLING_DIR, "aptitude_verification_sheet.csv")
    with open(export_csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "Question_ID",
            "Category",
            "Difficulty",
            "Question_Text",
            "Option_A",
            "Option_B",
            "Option_C",
            "Option_D",
            "Model_Correct_Answer",
            "Human_Correct_Option (A-D) [PENDING]",
            "Is_Ambiguous (Y/N) [PENDING]",
            "Category_Fit (Y/N) [PENDING]",
            "Difficulty_Fit (Y/N) [PENDING]",
            "Human_Comments [PENDING]"
        ])
        for idx, d in enumerate(accepted_drafts, start=1):
            opts = d.options
            opt_a = opts[0] if len(opts) > 0 else ""
            opt_b = opts[1] if len(opts) > 1 else ""
            opt_c = opts[2] if len(opts) > 2 else ""
            opt_d = opts[3] if len(opts) > 3 else ""
            writer.writerow([
                f"LLM_Q_{idx:02d}",
                d.category,
                d.difficulty,
                d.question,
                opt_a,
                opt_b,
                opt_c,
                opt_d,
                d.correct_answer,
                "", "", "", "", ""
            ])
            
    return {
        "test_name": "E.3_E.4_LLM_Generation_and_Verification",
        "total_requested": total_requested,
        "total_accepted": len(accepted_drafts),
        "overall_pass_rate_pct": round(len(accepted_drafts) / max(1, total_requested) * 100.0, 1),
        "category_breakdown": category_metrics,
        "human_labelling_sheet_exported": export_csv_path,
        "human_verification_status": "PENDING HUMAN LABELS"
    }

def run_test_e5_scoring_boundary_correctness():
    print("[E.5] Testing Aptitude Scoring Engine Boundary Correctness...")
    # Test submission against the 20-question hardcoded curated bank
    from app.services.aptitude_service import APTITUDE_QUESTION_BANK
    
    # 1. 100% Perfect Submission
    perfect_answers = {q["id"]: q["correct_option"] for q in APTITUDE_QUESTION_BANK}
    res_100 = AptitudeEvaluationService.evaluate_submission(perfect_answers, time_taken_seconds=120)
    
    # 2. 0% All Wrong Submission
    wrong_answers = {}
    for q in APTITUDE_QUESTION_BANK:
        options = ["A", "B", "C", "D"]
        options.remove(q["correct_option"])
        wrong_answers[q["id"]] = options[0]
    res_0 = AptitudeEvaluationService.evaluate_submission(wrong_answers, time_taken_seconds=120)
    
    # 3. Exactly 50% Submission (10 correct, 10 wrong)
    half_answers = {}
    for i, q in enumerate(APTITUDE_QUESTION_BANK):
        if i < 10:
            half_answers[q["id"]] = q["correct_option"]
        else:
            options = ["A", "B", "C", "D"]
            options.remove(q["correct_option"])
            half_answers[q["id"]] = options[0]
    res_50 = AptitudeEvaluationService.evaluate_submission(half_answers, time_taken_seconds=120)
    
    # 4. Zero Attempted (Empty dictionary)
    res_empty = AptitudeEvaluationService.evaluate_submission({}, time_taken_seconds=0)
    
    # Check mathematical correctness
    c_100 = (res_100["total_score"] == 100.0 and res_100["accuracy"] == 100.0 and res_100["correct_answers"] == 20)
    c_0 = (res_0["total_score"] == 0.0 and res_0["accuracy"] == 0.0 and res_0["correct_answers"] == 0)
    c_50 = (res_50["total_score"] == 50.0 and res_50["accuracy"] == 50.0 and res_50["correct_answers"] == 10)
    c_empty = (res_empty["total_score"] == 0.0 and res_empty["accuracy"] == 0.0 and res_empty["attempted_questions"] == 0 and res_empty["unattempted_questions"] == 20)
    
    return {
        "test_name": "E.5_Aptitude_Scoring_Boundary_Correctness",
        "cases": {
            "perfect_100_pct": {
                "expected_score": 100.0,
                "actual_score": res_100["total_score"],
                "expected_correct": 20,
                "actual_correct": res_100["correct_answers"],
                "passed": c_100
            },
            "zero_0_pct": {
                "expected_score": 0.0,
                "actual_score": res_0["total_score"],
                "expected_correct": 0,
                "actual_correct": res_0["correct_answers"],
                "passed": c_0
            },
            "half_50_pct": {
                "expected_score": 50.0,
                "actual_score": res_50["total_score"],
                "expected_correct": 10,
                "actual_correct": res_50["correct_answers"],
                "passed": c_50
            },
            "empty_unattempted": {
                "expected_score": 0.0,
                "actual_score": res_empty["total_score"],
                "expected_unattempted": 20,
                "actual_unattempted": res_empty["unattempted_questions"],
                "passed": c_empty
            }
        },
        "all_cases_passed": all([c_100, c_0, c_50, c_empty])
    }

if __name__ == "__main__":
    e1 = run_test_e1_jd_weighting()
    e2 = run_test_e2_question_bank_audit()
    e3 = run_test_e3_e4_llm_generation_and_verification()
    e5 = run_test_e5_scoring_boundary_correctness()
    
    results = {
        "E1_jd_weighting": e1,
        "E2_question_bank_audit": e2,
        "E3_E4_llm_generation": e3,
        "E5_scoring_correctness": e5
    }
    
    out_file = os.path.join(RESULTS_DIR, "test_e_aptitude.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
        
    print(f"Results written to: {out_file}")
    print(f"Summary: E.1 Backend Tech Share={e1['evaluations']['Backend Engineer']['technical_share_pct']}% | E.2 DB Bank Size={e2['total_questions']} | E.3 LLM Yield={e3['total_accepted']}/{e3['total_requested']} | E.5 Scoring={e5['all_cases_passed']}")
