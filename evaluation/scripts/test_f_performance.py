"""
Test Suite F: Performance Benchmarking & Resource Profiling
- F.1: Latency benchmarking (30 timed runs each for Resume Parsing, Full ATS Analysis, and Selector/Test Generation)
- F.2: LLM Latency, Token Usage, and Cost Profiling
"""

import json
import os
import sys
import time
import numpy as np

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.core.database import SessionLocal
from app.services.resume_parser import parse_resume
from app.services.text_cleaner import clean_resume_text
from app.services.section_detector import detect_sections
from app.services.info_extractor import extract_all
from app.services.jd_processor import process_jd
from app.services.matching_engine import match_skills
from app.services.ats_service import ATSService
from app.services.aptitude_selector import select_questions_for_jd
from app.services.llm_service import generate_text, is_configured

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
RESULTS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "results"))
os.makedirs(RESULTS_DIR, exist_ok=True)

with open(os.path.join(DATA_DIR, "job_descriptions.json"), "r", encoding="utf-8") as f:
    JDS = json.load(f)

with open(os.path.join(DATA_DIR, "resumes_corpus.json"), "r", encoding="utf-8") as f:
    RESUMES = json.load(f)

def benchmark_latencies(func, runs=30):
    latencies = []
    for _ in range(runs):
        t0 = time.perf_counter()
        func()
        t1 = time.perf_counter()
        latencies.append(t1 - t0)
    arr = np.array(latencies)
    return {
        "runs": runs,
        "mean_seconds": round(float(np.mean(arr)), 4),
        "median_seconds": round(float(np.median(arr)), 4),
        "std_seconds": round(float(np.std(arr)), 4),
        "min_seconds": round(float(np.min(arr)), 4),
        "max_seconds": round(float(np.max(arr)), 4),
        "p95_seconds": round(float(np.percentile(arr, 95)), 4),
        "raw_latencies": [round(float(x), 4) for x in arr]
    }

def run_test_f1_latencies():
    print("[F.1] Running Latency Benchmarks (30 trials each)...")
    
    # 1. Resume Parsing Latency (Single-Col PDF, reading bytes)
    pdf_path = os.path.join(DATA_DIR, "resume_single_col.pdf")
    with open(pdf_path, "rb") as f:
        pdf_bytes = f.read()
    
    def parse_op():
        parse_resume("resume_single_col.pdf", pdf_bytes)
        
    print(" - Benchmarking Resume Parsing (30 runs)...")
    bench_parse = benchmark_latencies(parse_op, runs=30)
    
    # 2. Full ATS Analysis Pipeline (Cleaning, Sections, Info Extraction, JD, Matching, ATS Scoring)
    resume_text = RESUMES["candidate_backend"]
    jd_text = JDS["backend_engineer"]["text"]
    
    def ats_op():
        cleaned = clean_resume_text(resume_text)
        sections = detect_sections(cleaned)
        extracted = extract_all(cleaned, sections)
        jd_res = process_jd(jd_text)
        match_res = match_skills(extracted["skills"], jd_res["required_skills"], jd_res["preferred_skills"], sections)
        ATSService.calculate_ats_score(
            resume_text=cleaned,
            job_description=jd_res["cleaned_jd"] or jd_text,
            matched_skills=match_res["matched_skills"],
            missing_skills=match_res["missing_skills"],
            underrepresented_skills=match_res["underrepresented_skills"],
            detected_sections=sections
        )
        
    print(" - Benchmarking ATS Analysis Pipeline (30 runs)...")
    bench_ats = benchmark_latencies(ats_op, runs=30)
    
    # 3. Aptitude Test Question Selection (from DB, 30 runs)
    db = SessionLocal()
    def selector_op():
        select_questions_for_jd(
            db=db,
            target_role="Software Engineer",
            job_description=jd_text,
            num_questions=10,
            difficulty="All"
        )
        
    print(" - Benchmarking Aptitude Question Selection (30 runs)...")
    bench_selector = benchmark_latencies(selector_op, runs=30)
    db.close()
    
    return {
        "test_name": "F.1_Latency_Benchmarks",
        "trials_per_operation": 30,
        "resume_parsing": bench_parse,
        "full_ats_analysis": bench_ats,
        "aptitude_selection": bench_selector
    }

def run_test_f2_llm_profiling():
    print("[F.2] Profiling LLM Calls, Latencies, and Token Usage...")
    # Perform 10 timed LLM explanation calls to profile inference latency and token overhead
    llm_latencies = []
    approx_prompt_tokens = []
    approx_completion_tokens = []
    
    sample_prompt = (
        "Question: A train 180 meters long runs at 54 km/h. How many seconds does it take to pass a pole?\n"
        "Options:\n- 10 seconds\n- 12 seconds\n- 14 seconds\n- 15 seconds\n"
        "Correct answer: 12 seconds\n\n"
        "Explain in 2-3 short sentences why the answer is correct."
    )
    
    # Run 10 trials
    num_trials = 10
    for i in range(num_trials):
        t0 = time.perf_counter()
        reply = generate_text(sample_prompt, system="You are an aptitude tutor.", temperature=0.3)
        t1 = time.perf_counter()
        llm_latencies.append(t1 - t0)
        # Approximate tokens (standard rule of thumb: ~4 characters per token)
        p_toks = len(sample_prompt) // 4
        c_toks = len(reply) // 4
        approx_prompt_tokens.append(p_toks)
        approx_completion_tokens.append(c_toks)
        time.sleep(0.5)  # respectful rate pacing
        
    lat_arr = np.array(llm_latencies)
    
    # Cost estimation for Groq llama-3.3-70b-versatile ($0.59 / 1M prompt, $0.79 / 1M completion)
    avg_p = float(np.mean(approx_prompt_tokens))
    avg_c = float(np.mean(approx_completion_tokens))
    cost_per_call = (avg_p * 0.59 / 1_000_000) + (avg_c * 0.79 / 1_000_000)
    
    return {
        "test_name": "F.2_LLM_Resource_Profiling",
        "provider": "Groq",
        "model": "llama-3.3-70b-versatile",
        "trials": num_trials,
        "latency_stats": {
            "mean_seconds": round(float(np.mean(lat_arr)), 3),
            "median_seconds": round(float(np.median(lat_arr)), 3),
            "p95_seconds": round(float(np.percentile(lat_arr, 95)), 3),
            "min_seconds": round(float(np.min(lat_arr)), 3),
            "max_seconds": round(float(np.max(lat_arr)), 3)
        },
        "token_usage_estimate": {
            "mean_prompt_tokens": round(avg_p, 1),
            "mean_completion_tokens": round(avg_c, 1),
            "mean_total_tokens": round(avg_p + avg_c, 1),
            "estimated_cost_usd_per_call": f"${cost_per_call:.6f}"
        }
    }

if __name__ == "__main__":
    f1 = run_test_f1_latencies()
    f2 = run_test_f2_llm_profiling()
    
    results = {
        "F1_latencies": f1,
        "F2_llm_profiling": f2
    }
    
    out_file = os.path.join(RESULTS_DIR, "test_f_performance.json")
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
        
    print(f"Results written to: {out_file}")
    print(f"Summary: Resume Parsing Mean={f1['resume_parsing']['mean_seconds']}s | ATS Analysis Mean={f1['full_ats_analysis']['mean_seconds']}s | LLM Call Mean={f2['latency_stats']['mean_seconds']}s")
