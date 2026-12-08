"""
Test Suite D: Skill-Gap Analysis Engine
- D.1: SYNTHETIC Perturbation Test (Precision, Recall, F1 under controlled skill additions and deletions)
- D.2: Deterministic Priority & Category Taxonomy Verification
"""

import json
import os
import sys
import numpy as np

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.services.skillgap_service import SkillGapService, calculate_priority, get_skill_category
from app.services.jd_processor import process_jd
from app.services.matching_engine import match_skills
from app.services.text_cleaner import clean_resume_text
from app.services.section_detector import detect_sections
from app.services.info_extractor import extract_skills

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
os.makedirs(RESULTS_DIR, exist_ok=True)

with open(os.path.join(DATA_DIR, "job_descriptions.json"), "r", encoding="utf-8") as f:
    JDS = json.load(f)

with open(os.path.join(DATA_DIR, "resumes_corpus.json"), "r", encoding="utf-8") as f:
    RESUMES = json.load(f)

# ---------------------------------------------------------------------------
# D.1 SYNTHETIC PERTURBATION EXPERIMENT
# ---------------------------------------------------------------------------
# We test 5 controlled synthetic trials:
# In each trial:
# - Target JD has a set of required skills.
# - Base resume is modified with:
#   1. Injected Skills (+S): 3 known skills added to the resume that the JD requires.
#   2. Removed Skills (-S): 3 known skills removed from the resume that the JD requires.
# We then measure:
# - Precision: Injected skills correctly detected as Matched (not false alarms).
# - Recall: Removed skills correctly detected as Missing (not missed).
# - F1 Score: Harmonic mean.
# ---------------------------------------------------------------------------

SYNTHETIC_TRIALS = [
    {
        "trial_id": "SYNTHETIC_TRIAL_1",
        "base_resume_key": "candidate_backend",
        "target_jd_key": "backend_engineer",
        "injected_skills": ["Kafka", "GraphQL", "Kubernetes"],
        "removed_skills": ["FastAPI", "Redis", "Django"]
    },
    {
        "trial_id": "SYNTHETIC_TRIAL_2",
        "base_resume_key": "candidate_frontend",
        "target_jd_key": "frontend_developer",
        "injected_skills": ["Vue.js", "Angular", "Next.js"],
        "removed_skills": ["React", "TypeScript", "Tailwind CSS"]
    },
    {
        "trial_id": "SYNTHETIC_TRIAL_3",
        "base_resume_key": "candidate_fresher",
        "target_jd_key": "backend_engineer",
        "injected_skills": ["PostgreSQL", "FastAPI", "Docker"],
        "removed_skills": ["Python", "SQL", "Flask"]
    },
    {
        "trial_id": "SYNTHETIC_TRIAL_4",
        "base_resume_key": "candidate_backend",
        "target_jd_key": "devops_engineer",
        "injected_skills": ["Terraform", "Ansible", "Kubernetes"],
        "removed_skills": ["Docker", "Linux", "Git"]
    },
    {
        "trial_id": "SYNTHETIC_TRIAL_5",
        "base_resume_key": "candidate_frontend",
        "target_jd_key": "data_analyst",
        "injected_skills": ["Tableau", "Power BI", "Excel"],
        "removed_skills": ["JavaScript", "HTML", "CSS"]
    }
]

def apply_synthetic_perturbations(base_text: str, injected: list, removed: list) -> str:
    text = base_text
    # 1. Remove skills (case-insensitive word boundary replacement)
    import re
    for r_skill in removed:
        pattern = re.compile(r'\b' + re.escape(r_skill) + r'\b', re.IGNORECASE)
        text = pattern.sub("", text)
    
    # 2. Inject skills explicitly into the SKILLS section
    skills_injection = ", ".join(injected)
    if "SKILLS" in text:
        text = text.replace("SKILLS\n", f"SKILLS\nInjected: {skills_injection}\n")
    else:
        text = f"SKILLS\nInjected: {skills_injection}\n\n" + text
    return text

def run_test_d1_synthetic_perturbation():
    print("[D.1] Running SYNTHETIC Perturbation Test...")
    trial_results = []
    
    all_tp = 0
    all_fp = 0
    all_fn = 0
    
    for trial in SYNTHETIC_TRIALS:
        base_resume = RESUMES[trial["base_resume_key"]]
        jd_text = JDS[trial["target_jd_key"]]["text"]
        
        # Ensure JD explicitly mentions both injected and removed skills so they are in the target evaluation set
        augmented_jd = jd_text + "\nTarget Requirements: " + ", ".join(trial["injected_skills"] + trial["removed_skills"])
        
        perturbed_resume = apply_synthetic_perturbations(
            base_resume, trial["injected_skills"], trial["removed_skills"]
        )
        
        # Run pipeline
        cleaned_resume = clean_resume_text(perturbed_resume)
        sections = detect_sections(cleaned_resume)
        parsed_skills = extract_skills(cleaned_resume, sections)
        
        jd_res = process_jd(augmented_jd)
        gap_res = SkillGapService.analyze_gap(
            parsed_skills=parsed_skills,
            job_description=augmented_jd,
            sections=sections,
            jd_result=jd_res
        )
        
        matched_set = set(gap_res["matched_skills"])
        all_matched_set = set(gap_res["matched_skills"] + gap_res.get("preferred_matched", []))
        missing_set = set(gap_res["missing_skills"] + gap_res.get("preferred_missing", []))
        
        # Required-only evaluation:
        tp_injected_req = sum(1 for s in trial["injected_skills"] if s in matched_set)
        # All-matched evaluation (including preferred):
        tp_injected_all = sum(1 for s in trial["injected_skills"] if s in all_matched_set)
        
        tp_removed = sum(1 for s in trial["removed_skills"] if s in missing_set)
        fp_removed = sum(1 for s in trial["removed_skills"] if s in all_matched_set)
        fn_injected_all = sum(1 for s in trial["injected_skills"] if s not in all_matched_set)
        
        trial_tp = tp_injected_all + tp_removed
        trial_fp = fp_removed
        trial_fn = fn_injected_all
        
        all_tp += trial_tp
        all_fp += trial_fp
        all_fn += trial_fn
        
        prec = trial_tp / (trial_tp + trial_fp) if (trial_tp + trial_fp) > 0 else 0.0
        rec = trial_tp / (trial_tp + trial_fn) if (trial_tp + trial_fn) > 0 else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
        
        trial_results.append({
            "trial_id": trial["trial_id"],
            "base_resume": trial["base_resume_key"],
            "target_jd": trial["target_jd_key"],
            "injected_skills": trial["injected_skills"],
            "removed_skills": trial["removed_skills"],
            "detected_in_required_matched": [s for s in trial["injected_skills"] if s in matched_set],
            "detected_in_all_matched": [s for s in trial["injected_skills"] if s in all_matched_set],
            "detected_in_missing": [s for s in trial["removed_skills"] if s in missing_set],
            "true_positives": trial_tp,
            "false_positives": trial_fp,
            "false_negatives": trial_fn,
            "precision": round(prec, 3),
            "recall": round(rec, 3),
            "f1_score": round(f1, 3)
        })
        
    overall_prec = all_tp / (all_tp + all_fp) if (all_tp + all_fp) > 0 else 0.0
    overall_rec = all_tp / (all_tp + all_fn) if (all_tp + all_fn) > 0 else 0.0
    overall_f1 = (2 * overall_prec * overall_rec) / (overall_prec + overall_rec) if (overall_prec + overall_rec) > 0 else 0.0
    
    return {
        "test_name": "D.1_SYNTHETIC_Skill_Gap_Perturbation",
        "data_tag": "SYNTHETIC",
        "num_trials": len(SYNTHETIC_TRIALS),
        "total_ground_truth_modifications": len(SYNTHETIC_TRIALS) * 6,
        "aggregate_true_positives": all_tp,
        "aggregate_false_positives": all_fp,
        "aggregate_false_negatives": all_fn,
        "aggregate_precision": round(overall_prec, 3),
        "aggregate_recall": round(overall_rec, 3),
        "aggregate_f1_score": round(overall_f1, 3),
        "trials": trial_results
    }

def run_test_d2_priority_and_taxonomy():
    print("[D.2] Testing Priority Rules and Taxonomy Mapping...")
    # Test high-frequency skill priority
    test_jd_text = "We require Python. Python is essential. Strong Python programming needed. Also requires SQL."
    jd_res = process_jd(test_jd_text)
    
    # Priority check:
    # Python appears 3 times in JD -> High priority
    prio_python = calculate_priority("Python", is_required=True, jd_text=test_jd_text, required_skills=jd_res["required_skills"])
    # SQL appears 1 time and list is <= 3 items -> High priority
    prio_sql = calculate_priority("SQL", is_required=True, jd_text=test_jd_text, required_skills=jd_res["required_skills"])
    # Bonus skill not required -> Low priority
    prio_docker = calculate_priority("Docker", is_required=False, jd_text=test_jd_text, required_skills=jd_res["required_skills"])
    
    # Taxonomy checks across sample skills
    taxonomy_checks = {
        "Python": get_skill_category("Python"),
        "React": get_skill_category("React"),
        "FastAPI": get_skill_category("FastAPI"),
        "PostgreSQL": get_skill_category("PostgreSQL"),
        "Docker": get_skill_category("Docker"),
        "Machine Learning": get_skill_category("Machine Learning"),
        "System Design": get_skill_category("System Design"),
        "Git": get_skill_category("Git")
    }
    
    return {
        "test_name": "D.2_Priority_and_Taxonomy_Consistency",
        "priority_verifications": {
            "high_freq_required_python": prio_python,
            "required_short_list_sql": prio_sql,
            "non_required_docker": prio_docker
        },
        "taxonomy_sample_mappings": taxonomy_checks,
        "is_taxonomy_consistent": all(v != "Technical Skills" for v in taxonomy_checks.values())
    }

if __name__ == "__main__":
    d1 = run_test_d1_synthetic_perturbation()
    d2 = run_test_d2_priority_and_taxonomy()
    
    results = {
        "D1_synthetic_perturbation": d1,
        "D2_priority_and_taxonomy": d2
    }
    
    out_file = os.path.join(RESULTS_DIR, "test_d_skill_gap.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
        
    print(f"Results written to: {out_file}")
    print(f"Summary: D.1 [SYNTHETIC] Precision={d1['aggregate_precision']}, Recall={d1['aggregate_recall']}, F1={d1['aggregate_f1_score']}")
