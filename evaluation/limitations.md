# Limitations of the Empirical Evaluation

This document outlines the methodological and scope limitations of the evaluation conducted on the Prep-Pilot platform, ensuring honest and transparent academic reporting.

---

## 1. Scope & Unimplemented Modules
1. **Mock Interview Module Absence:**
   - The platform includes API stubs for `/interview/submit` and `/interview/slots`, but **does not implement an automated AI mock interviewer**, real-time audio/video processing, or automated speech-to-text scoring.
   - Consequently, the interview module could not be evaluated for pedagogical efficacy, natural language comprehension, or audio latency. Any claims regarding automated interview evaluation must be omitted from the paper.

2. **Scheduling Functionality Stubs:**
   - The scheduling endpoints return pre-seeded static meeting URLs. There is no active Google Calendar/Outlook synchronization, no candidate booking conflict resolution, and no automated reminder pipeline implemented in the codebase.

---

## 2. Dataset & Sample Size Constraints
1. **Resume Sample Size ($N=10$ Ablation, $N=15$ Baseline Pairs):**
   - While the resume corpus was specifically constructed to test distinct candidate archetypes (Backend Specialist, Frontend Engineer, Fresher/Student, and variations), testing on a larger external corpus (e.g., Kaggle or open-source resume datasets with hundreds of resumes) would provide broader demographic and lexical variance.

2. **Synthetic Data for Skill Gap Testing:**
   - The skill-gap perturbation benchmark (Test D.1) evaluated 30 ground truth skill modifications across 5 trials.
   - While this provides a strictly controlled, reproducible benchmark yielding an F1 score of **0.966**, real-world candidate resumes frequently feature typos, irregular abbreviations (e.g., "Py" for Python, which Prep-Pilot intentionally rejects to avoid false positives), and complex narrative phrasings that synthetic insertions may not capture.

3. **Curated Question Bank Size:**
   - The local SQLite database currently contains 32 seed questions across 13 categories, alongside a 20-question hardcoded fallback bank.
   - In production campus placement drives, question banks typically require hundreds of questions per category to prevent question leakage among candidates.

---

## 3. LLM Model & Provider Specifics
1. **Single Evaluated Provider (Groq `llama-3.3-70b-versatile`):**
   - All LLM-based generation and self-consistency tests were conducted via the Groq API running `llama-3.3-70b-versatile`.
   - Although the codebase implements adapters for Google Gemini (`gemini-flash-latest`), OpenRouter, and local Ollama, comparative multi-model evaluations were not executed in this test cycle.

2. **Logical Reasoning Generator Rejection Rate:**
   - During Test E.3, the LLM achieved a 100% acceptance yield for Technical and Verbal questions, and 80% for Quantitative questions, but **0% yield for Logical Reasoning questions** (all 5 drafts were rejected by the Layer 2 blind-solve verifier or model rate limits).
   - This reveals a key limitation in using general-purpose LLMs for multi-step syllogisms or seating arrangement puzzles without specialized reasoning prompts (e.g., Chain-of-Thought or programmatic constraint solvers).

---

## 4. Optical Character Recognition (OCR) Limitation
1. **Rejection of Scanned / Image-Only PDFs:**
   - The resume parser relies on PyMuPDF (`fitz`) and `python-docx`. It does not integrate an OCR engine (such as Tesseract or AWS Textract).
   - As demonstrated in Test B.1, scanned image-only PDFs are safely rejected with a descriptive error message (`ResumeParseError`), but cannot be parsed without external pre-processing.

---

## 5. Human-Labelled Ground Truth Status
1. **Recruiter Alignment Pending Human Annotations:**
   - Prep-Pilot's ATS score demonstrated a strong correlation ($r = 0.930$) with a naive Jaccard lexical baseline, but true correlation with professional human recruiters remains **pending human data collection**.
   - Standardized evaluation sheets have been provided in `/evaluation/human_labelling/`, requiring ratings from at least 3 independent recruiters across 10 resume-JD pairs to compute Spearman's $\rho$ and Cohen's $\kappa$.

2. **SME Answer Key Verification Pending Annotations:**
   - 14 LLM-generated questions passed the automated two-layer self-consistency filter and were exported to `/evaluation/human_labelling/aptitude_verification_sheet.csv`. Subject matter expert (SME) validation of these questions is pending manual annotation by educators.

---

## 6. Local Database & Concurrency
1. **SQLite vs. Production PostgreSQL:**
   - Benchmark latencies were measured on local SQLite 3 files (`prep_pilot.db`). In enterprise campus placement scenarios with hundreds of concurrent test-takers, a production PostgreSQL database with connection pooling will be required.
