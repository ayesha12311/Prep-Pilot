"""
Test Suite C: ATS Scoring Behavior
- C.1: Determinism (same input run 10 times -> standard deviation, min, max)
- C.2: Sensitivity (1 resume tested against 5 diverse JDs -> score spread)
- C.3: Component Ablation (remove text_similarity, skill_match, structure, completeness -> MAE & rank correlation)
- C.4: Baseline Comparison (compare ATS score vs naive Jaccard keyword overlap baseline)
"""

import json
import os
import sys
import numpy as np
from scipy.stats import spearmanr, pearsonr

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.services.ats_service import ATSService, ATS_WEIGHTS
from app.services.text_cleaner import clean_resume_text
from app.services.section_detector import detect_sections
from app.services.info_extractor import extract_all
from app.services.jd_processor import process_jd
from app.services.matching_engine import match_skills

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
os.makedirs(RESULTS_DIR, exist_ok=True)

with open(os.path.join(DATA_DIR, "job_descriptions.json"), "r", encoding="utf-8") as f:
    JDS = json.load(f)

with open(os.path.join(DATA_DIR, "resumes_corpus.json"), "r", encoding="utf-8") as f:
    RESUMES = json.load(f)

def evaluate_ats_pipeline(resume_text: str, jd_text: str, custom_weights: dict = None):
    cleaned_resume = clean_resume_text(resume_text)
    sections = detect_sections(cleaned_resume)
    extracted = extract_all(cleaned_resume, sections)
    jd_res = process_jd(jd_text)
    match_res = match_skills(
        resume_skills=extracted["skills"],
        jd_required_skills=jd_res["required_skills"],
        jd_preferred_skills=jd_res["preferred_skills"],
        sections=sections
    )
    
    if custom_weights is None:
        res = ATSService.calculate_ats_score(
            resume_text=cleaned_resume,
            job_description=jd_res["cleaned_jd"] or jd_text,
            matched_skills=match_res["matched_skills"],
            missing_skills=match_res["missing_skills"],
            underrepresented_skills=match_res["underrepresented_skills"],
            detected_sections=sections
        )
        return res
    else:
        # Custom ablation weights
        c_text = ATSService._text_similarity_score(cleaned_resume, jd_res["cleaned_jd"] or jd_text)
        c_skill = ATSService._skill_match_score(match_res["matched_skills"], match_res["missing_skills"], match_res["underrepresented_skills"])
        c_struct = ATSService._structure_score(sections)
        c_comp = ATSService._completeness_score(cleaned_resume, sections)
        
        total_w = sum(custom_weights.values())
        if total_w == 0:
            total_w = 1.0
        score = (
            c_text * custom_weights.get("text_similarity", 0.0) +
            c_skill * custom_weights.get("skill_match", 0.0) +
            c_struct * custom_weights.get("resume_structure", 0.0) +
            c_comp * custom_weights.get("completeness", 0.0)
        ) / total_w
        return {
            "ats_score": round(min(score, 100.0), 1),
            "score_breakdown": {
                "text_similarity": round(c_text * custom_weights.get("text_similarity", 0.0), 1),
                "skill_match": round(c_skill * custom_weights.get("skill_match", 0.0), 1),
                "resume_structure": round(c_struct * custom_weights.get("resume_structure", 0.0), 1),
                "completeness": round(c_comp * custom_weights.get("completeness", 0.0), 1),
                "_raw_text_similarity": c_text,
                "_raw_skill_match": c_skill,
                "_raw_resume_structure": c_struct,
                "_raw_completeness": c_comp
            }
        }

def compute_jaccard_overlap(resume_text: str, jd_text: str) -> float:
    """Naive baseline: vocabulary Jaccard similarity scaled 0-100."""
    import re
    r_words = set(re.findall(r'\b[a-zA-Z]{3,}\b', resume_text.lower()))
    j_words = set(re.findall(r'\b[a-zA-Z]{3,}\b', jd_text.lower()))
    if not r_words or not j_words:
        return 0.0
    intersection = len(r_words.intersection(j_words))
    union = len(r_words.union(j_words))
    return round((intersection / union) * 100.0, 2)

def run_test_c1_determinism():
    print("[C.1] Running Determinism Test (10 repeated runs)...")
    runs = []
    resume = RESUMES["candidate_backend"]
    jd = JDS["backend_engineer"]["text"]
    for i in range(10):
        res = evaluate_ats_pipeline(resume, jd)
        runs.append(res["ats_score"])
    
    std_dev = float(np.std(runs))
    min_score = float(np.min(runs))
    max_score = float(np.max(runs))
    
    return {
        "test_name": "C.1_ATS_Determinism",
        "iterations": len(runs),
        "scores": runs,
        "mean_score": float(np.mean(runs)),
        "std_dev": std_dev,
        "min_score": min_score,
        "max_score": max_score,
        "score_variance": float(np.var(runs)),
        "is_perfectly_deterministic": std_dev == 0.0
    }

def run_test_c2_sensitivity():
    print("[C.2] Running Sensitivity Test (1 Resume vs 5 Diverse JDs)...")
    resume = RESUMES["candidate_backend"]
    results = {}
    
    for jd_key, jd_data in JDS.items():
        res = evaluate_ats_pipeline(resume, jd_data["text"])
        results[jd_key] = {
            "jd_title": jd_data["title"],
            "ats_score": res["ats_score"],
            "breakdown": res["score_breakdown"]
        }
    
    scores = [v["ats_score"] for v in results.values()]
    return {
        "test_name": "C.2_ATS_Role_Sensitivity",
        "candidate": "candidate_backend",
        "scores_by_jd": results,
        "min_score": min(scores),
        "max_score": max(scores),
        "score_range_delta": round(max(scores) - min(scores), 1),
        "mean_score": round(float(np.mean(scores)), 1),
        "std_dev": round(float(np.std(scores)), 2)
    }

def run_test_c3_ablation():
    print("[C.3] Running Component Ablation Test...")
    candidate_keys = list(RESUMES.keys())
    # Create 7 additional synthetic candidate resumes for robust rank correlation (N=10)
    corpus = dict(RESUMES)
    base_text = RESUMES["candidate_backend"]
    
    extra_candidates = {
        "candidate_devops_pure": base_text.replace("FastAPI, Django", "Kubernetes, Terraform").replace("PostgreSQL, Redis", "AWS, GCP"),
        "candidate_data_eng": base_text.replace("FastAPI", "Pandas").replace("Django", "NumPy").replace("Redis", "SQL"),
        "candidate_light_skills": base_text.replace("FastAPI, Django, REST API, Microservices", "REST API"),
        "candidate_no_projects": base_text.split("PROJECTS")[0] + base_text.split("EDUCATION")[1],
        "candidate_no_experience": base_text.split("WORK EXPERIENCE")[0] + base_text.split("PROJECTS")[1],
        "candidate_minimal": "Student resume. Skills: Python, SQL. Contact: student@test.com, Phone: +91-1234567890. Education: B.Tech in CS 2024.",
        "candidate_fullstack": base_text + "\nFrontend: React, JavaScript, HTML, CSS, Tailwind CSS"
    }
    corpus.update(extra_candidates)
    
    jd = JDS["backend_engineer"]["text"]
    
    ablation_configs = {
        "full_model": ATS_WEIGHTS,
        "no_text_similarity": {"text_similarity": 0.0, "skill_match": 0.25, "resume_structure": 0.10, "completeness": 0.05},
        "no_skill_match": {"text_similarity": 0.60, "skill_match": 0.0, "resume_structure": 0.10, "completeness": 0.05},
        "no_resume_structure": {"text_similarity": 0.60, "skill_match": 0.25, "resume_structure": 0.0, "completeness": 0.05},
        "no_completeness": {"text_similarity": 0.60, "skill_match": 0.25, "resume_structure": 0.10, "completeness": 0.0}
    }
    
    scores_by_config = {cfg: [] for cfg in ablation_configs}
    candidate_names = list(corpus.keys())
    
    for c_name in candidate_names:
        c_text = corpus[c_name]
        for cfg_name, weights in ablation_configs.items():
            res = evaluate_ats_pipeline(c_text, jd, custom_weights=weights)
            scores_by_config[cfg_name].append(res["ats_score"])
    
    baseline_scores = np.array(scores_by_config["full_model"])
    ablation_metrics = {}
    
    for cfg_name, scores in scores_by_config.items():
        arr = np.array(scores)
        mae = float(np.mean(np.abs(arr - baseline_scores)))
        corr, _ = spearmanr(baseline_scores, arr)
        ablation_metrics[cfg_name] = {
            "mean_score": round(float(np.mean(arr)), 2),
            "mae_vs_baseline": round(mae, 2),
            "spearman_rank_correlation": round(float(corr), 3) if not np.isnan(corr) else 1.0,
            "individual_scores": {candidate_names[i]: scores[i] for i in range(len(scores))}
        }
        
    return {
        "test_name": "C.3_ATS_Component_Ablation",
        "sample_size": len(candidate_names),
        "target_jd": "backend_engineer",
        "ablation_results": ablation_metrics
    }

def run_test_c4_baseline_comparison():
    print("[C.4] Running Baseline Comparison (ATS vs Naive Jaccard Overlap)...")
    # Evaluate 15 pairs: 3 base resumes x 5 JDs
    pairs = []
    ats_scores = []
    jaccard_scores = []
    
    for r_name, r_text in RESUMES.items():
        for jd_name, jd_data in JDS.items():
            ats_res = evaluate_ats_pipeline(r_text, jd_data["text"])
            jaccard = compute_jaccard_overlap(r_text, jd_data["text"])
            
            ats_val = ats_res["ats_score"]
            ats_scores.append(ats_val)
            jaccard_scores.append(jaccard)
            pairs.append({
                "resume": r_name,
                "jd": jd_name,
                "ats_score": ats_val,
                "jaccard_overlap_pct": jaccard,
                "delta": round(ats_val - jaccard, 2)
            })
            
    p_corr, p_val = pearsonr(ats_scores, jaccard_scores)
    s_corr, s_val = spearmanr(ats_scores, jaccard_scores)
    
    return {
        "test_name": "C.4_Baseline_Comparison",
        "num_pairs_evaluated": len(pairs),
        "pearson_correlation": round(float(p_corr), 3),
        "pearson_p_value": float(p_val),
        "spearman_rank_correlation": round(float(s_corr), 3),
        "spearman_p_value": float(s_val),
        "mean_ats_score": round(float(np.mean(ats_scores)), 2),
        "mean_jaccard_score": round(float(np.mean(jaccard_scores)), 2),
        "pair_details": pairs
    }

if __name__ == "__main__":
    c1 = run_test_c1_determinism()
    c2 = run_test_c2_sensitivity()
    c3 = run_test_c3_ablation()
    c4 = run_test_c4_baseline_comparison()
    
    results = {
        "C1_determinism": c1,
        "C2_sensitivity": c2,
        "C3_ablation": c3,
        "C4_baseline_comparison": c4
    }
    
    out_file = os.path.join(RESULTS_DIR, "test_c_ats_scoring.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
        
    print(f"Results written to: {out_file}")
    print(f"Summary: C.1 Deterministic={c1['is_perfectly_deterministic']} (std={c1['std_dev']}) | C.2 Spread={c2['score_range_delta']} pts | C.4 Pearson r={c4['pearson_correlation']}")
