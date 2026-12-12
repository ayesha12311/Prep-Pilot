# Prep-Pilot Evaluation & Experimental Benchmark Suite

This directory contains the complete, reproducible experimental evaluation suite for **Prep-Pilot**, supporting the evaluation section of our research paper.

In adherence to strict scientific evaluation guidelines:
1. Every numeric figure reported comes directly from executable code.
2. Unimplemented modules (e.g. AI live speech interview, calendar booking) are marked explicitly as *"Not Implemented"* and excluded from evaluation.
3. No application source code was modified.
4. Synthetic perturbation benchmarks are segregated and labeled as `SYNTHETIC`.

---

## Directory Organization

```
evaluation/
├── 00_inventory.md               # Phase 1 comprehensive code audit & weight specifications
├── 01_test_plan.md               # Formal experimental test matrix & methodology
├── README.md                     # Replication instructions (this document)
├── limitations.md                # Full academic limitations disclosure
├── data/                         # Test corpora
│   ├── job_descriptions.json    # 5 diverse domain job descriptions
│   ├── resumes_corpus.json       # Plaintext resume profiles
│   ├── resume_single_col.pdf     # Single-column PDF test artifact
│   ├── resume_two_col.pdf        # Two-column layout PDF test artifact
│   ├── resume_table_based.docx   # Table-based DOCX test artifact
│   └── resume_scanned_image.pdf  # Image-only PDF test artifact
├── scripts/                      # Executable experimental benchmarks
│   ├── generate_test_data.py     # Generates test corpora & binary resume artifacts
│   ├── test_a_software_correctness.py  # A.1 regression + A.2 API robustness battery
│   ├── test_b_resume_parser.py   # B.1 format robustness + B.2 field extraction yield
│   ├── test_c_ats_scoring.py     # C.1 determinism + C.2 sensitivity + C.3 ablation + C.4 baseline
│   ├── test_d_skill_gap.py       # D.1 synthetic perturbation + D.2 priority & taxonomy
│   ├── test_e_aptitude.py        # E.1 JD weighting + E.2 bank audit + E.3 LLM self-consistency + E.5 scoring
│   ├── test_f_performance.py     # F.1 latency (30 trials) + F.2 LLM token/cost profiling
│   └── test_g_security.py        # G.1 session isolation + G.2 deadline enforcement + G.3 password cryptography
├── results/                      # Raw machine outputs & publication summary
│   ├── summary.md                # Publication-ready IEEE-style tables (TABLE I to IX)
│   ├── test_a_software_correctness.json
│   ├── test_b_resume_parser.json
│   ├── test_c_ats_scoring.json
│   ├── test_d_skill_gap.json
│   ├── test_e_aptitude.json
│   ├── test_f_performance.json
│   └── test_g_security.json
└── human_labelling/              # Human evaluation instruments & analysis scripts
    ├── ats_human_evaluation_sheet.csv   # Recruiter rating sheet for 10 resume-JD pairs
    ├── analyze_human_ats.py             # Script calculating Spearman rho & Cohen kappa
    ├── aptitude_verification_sheet.csv  # SME question review sheet (14 LLM questions)
    └── analyze_aptitude_labels.py       # Script calculating SME agreement & ambiguity
```

---

## Hardware & Software Requirements

- **Operating System:** Windows 10/11, macOS, or Linux
- **Python:** 3.11+ (Evaluated under Python 3.13.9)
- **Dependencies:** `fastapi`, `scikit-learn`, `pymupdf` (fitz), `python-docx`, `sqlalchemy`, `bcrypt`, `python-jose`, `pytest`, `httpx`, `pydantic`, `scipy`, `numpy`
- **LLM Credentials:** Groq API Key set in `backend/.env` (for Test E.3 and F.2)

---

## Step-by-Step Reproduction Guide

### Step 1: Environment Setup
Ensure your virtual environment is active and all required dependencies are installed:
```powershell
# From project root
cd backend
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install scipy
```

### Step 2: Regenerate Test Data Artifacts
```powershell
python ..\evaluation\scripts\generate_test_data.py
```
*Expected output: Generates `job_descriptions.json`, `resumes_corpus.json`, `resume_single_col.pdf`, `resume_two_col.pdf`, `resume_table_based.docx`, and `resume_scanned_image.pdf` in `evaluation/data/`.*

### Step 3: Run the Full Evaluation Battery
You can run each suite individually:

```powershell
# Test A: Software Correctness & API Boundary Battery
python ..\evaluation\scripts\test_a_software_correctness.py

# Test B: Resume Parsing Robustness & Extraction Yield
python ..\evaluation\scripts\test_b_resume_parser.py

# Test C: ATS Scoring Determinism, Sensitivity, Ablation, Baseline Overlap
python ..\evaluation\scripts\test_c_ats_scoring.py

# Test D: Skill-Gap Synthetic Perturbation Benchmark [SYNTHETIC]
python ..\evaluation\scripts\test_d_skill_gap.py

# Test E: Aptitude JD Weighting, Question Bank Audit, LLM Verification, Scoring
python ..\evaluation\scripts\test_e_aptitude.py

# Test F: Latency Benchmarks (30 runs each) & LLM Token Profiling
python ..\evaluation\scripts\test_f_performance.py

# Test G: Candidate Session Isolation, Deadlines, Password Cryptography
python ..\evaluation\scripts\test_g_security.py
```

### Step 4: Inspect Raw Outputs & Summary
All machine-readable outputs are stored in `evaluation/results/*.json`.  
The publication-ready tables are formatted in `evaluation/results/summary.md`.

### Step 5: Human Label Collection & Analysis
1. Recruit 3 technical recruiters to review `evaluation/human_labelling/ats_human_evaluation_sheet.csv` (1–5 Likert scale).
   - Once filled, execute: `python ..\evaluation\human_labelling\analyze_human_ats.py`
2. Recruit 2 technical educators to review `evaluation/human_labelling/aptitude_verification_sheet.csv`.
   - Once filled, execute: `python ..\evaluation\human_labelling\analyze_aptitude_labels.py`
