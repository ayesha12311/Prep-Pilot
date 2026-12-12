
# Prep-Pilot Comprehensive Evaluation Test Plan

**Document Version:** 1.0  
**Target Application:** Prep-Pilot Platform  
**Target Paper Section:** Evaluation & Experimental Results  
**Evaluation Mode:** Strict Empirical Execution (No fabricated, estimated, or illustrative data)  

---

## 1. Overview and Evaluation Principles

This test plan defines the empirical experiments, datasets, metrics, and execution protocols to evaluate the Prep-Pilot platform for academic publication.

### Core Testing Constraints:
1. **Zero Fabrication:** Every numeric figure reported in the final evaluation must originate directly from captured execution logs and raw output files.
2. **Implementation Fidelity:** Modules documented as incomplete or missing (e.g., automated speech interview analysis, live booking calendar) will be reported explicitly as *"Not Implemented"* and excluded from evaluation rather than mocked.
3. **Source Code Immutability:** No application source code in `backend/` or `frontend/` will be altered. All test harnesses, synthetic generators, evaluation scripts, raw outputs, and labelling instruments will reside strictly inside `/evaluation`.
4. **Reproducibility:** All stochastic processes (data perturbation, question sampling) will utilize fixed pseudo-random seeds (`SEED = 42`). Hardware, operating system, and runtime library versions are recorded.
5. **Separation of Synthetic and Real Data:** Synthetic perturbations (e.g., injected/removed skills) will be explicitly tagged as `SYNTHETIC` and analyzed independently from unmodified real-world sample data.
6. **Separation of Automated and Human Evaluation:** Where human rater judgment is required (e.g., human-graded resume-JD alignment, correctness validation of LLM-generated questions), standard data collection protocols and analysis scripts will be provided, with empirical slots designated as *"Pending Human Labels"*.

---

## 2. Experimental Test Matrix

| ID | Test Category | Target Question | Data & Inputs | Evaluation Metric | Auto / Human | Expected Duration |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| **A.1** | Software Correctness | Does the current implementation pass all unit, integration, and regression tests? | Existing 166 automated test cases in `backend/tests/` | Pass rate, failure count, execution duration, test collection breakdown | Fully Automatic | ~30s |
| **A.2** | API Robustness | Does the API handle invalid, malformed, or boundary inputs gracefully without unhandled 500 crashes? | Synthetic test suite: empty JD, missing resume, invalid extension (.doc, .txt, .exe), corrupted PDF bytes, 10MB oversize PDF, expired token | HTTP Status Code compliance (400, 422, 401, 404), error payload schema validity | Fully Automatic | ~10s |
| **B.1** | Resume Parser Format Robustness | How robust is the parsing engine across different document formats and layout complexities? | Corpus of 12 sample resumes across 4 layout types: single-column PDF, two-column PDF, table-based DOCX, and scanned/image-only PDF | Parsing success rate (%), raw text yield (character count), format detection accuracy | Fully Automatic | ~15s |
| **B.2** | Resume Field Extraction Yield | Which core structured resume fields are reliably extracted across document layouts? | Corpus of 12 sample resumes from B.1 | Extraction yield (%) for: Skills, Education, Experience, Projects, Certifications, Contact Info | Fully Automatic | ~15s |
| **C.1** | ATS Scoring Determinism | Is the ATS scoring algorithm deterministic given identical inputs across repeated runs? | 5 distinct resume-JD pairs, each evaluated 10 consecutive times | Standard deviation ($\sigma$), Min, Max, Range of computed score ($0.0$ expected variance) | Fully Automatic | ~10s |
| **C.2** | ATS Scoring Role Sensitivity | Does the ATS score discriminate between well-matched and mismatched job descriptions for a single candidate? | 1 candidate resume evaluated against 5 diverse industry JDs (Frontend, Backend, DevOps, Data Analyst, Product Manager) | ATS Score spread, dynamic range ($\Delta = \text{Max} - \text{Min}$), component contribution shifts | Fully Automatic | ~10s |
| **C.3** | ATS Component Ablation | What is the quantitative impact of each scoring component ($c_{\text{text}}, c_{\text{skill}}, c_{\text{struct}}, c_{\text{comp}}$) on absolute scores and candidate rankings? | 10 candidate resumes ranked against a common Software Engineer JD; ablated by setting each component weight to 0.0 (renormalized) | Mean Absolute Error (MAE) vs. baseline, Spearman rank correlation ($\rho$), Kendall's $\tau$ | Fully Automatic | ~15s |
| **C.4** | Baseline Comparison (ATS vs Naive Keyword Overlap) | How does Prep-Pilot's weighted ATS score differ from a naive Jaccard keyword overlap baseline? | 15 resume-JD pairs | Pearson correlation ($r$), Spearman rank correlation ($\rho$), Mean score delta | Fully Automatic | ~10s |
| **C.5** | Human ATS Alignment Protocol | How strongly does Prep-Pilot's ATS score correlate with human recruiter judgments? | 10 anonymized resume-JD pairs evaluated by independent human raters | Spearman's rank correlation ($\rho$), Cohen's quadratic weighted kappa ($\kappa$) | **Needs Human Labels** (Sheet + script created) | Post-labelling |
| **D.1** | Skill-Gap Detection Accuracy (SYNTHETIC) | What is the precision, recall, and F1 score of the deterministic skill gap engine under controlled skill perturbation? | 5 base resumes perturbed with controlled skill additions (+5 known skills) and removals (-5 known skills), producing 10 synthetic test cases | Precision, Recall, F1 score of detected gaps vs. ground truth perturbation mask | Fully Automatic (Synthetic) | ~15s |
| **D.2** | Skill Priority & Category Consistency | Does the skill gap engine deterministically assign priority (High/Medium/Low) according to JD frequency and taxonomy? | 5 diverse JDs with known high-frequency keywords | Categorization accuracy against canonical taxonomy, Priority distribution consistency | Fully Automatic | ~10s |
| **E.1** | Aptitude JD Domain Weighting | Does the selector dynamically shift question category quotas toward technical domains highlighted in the JD? | 4 diverse JDs (Backend Developer, Data Analyst, Consultant/Strategy, Technical Writer) | Category percentage allocation (Quant, Logical, Verbal, Technical, SQL, System Design) | Fully Automatic | ~10s |
| **E.2** | Question Bank Inventory Audit | What is the current capacity and coverage of the pre-seeded question bank? | Query over active SQLite database | Total questions, distribution across categories, difficulty levels, and role tags | Fully Automatic | ~5s |
| **E.3** | LLM Generation & Self-Consistency Rate | What is the pass rate of LLM-generated questions through Layer 1 (structural) and Layer 2 (blind-solve verification)? | Sample of 20 LLM-generated questions across categories (Quant, Logical, Verbal, Technical) | Layer 1 pass rate (%), Layer 2 blind-solve consistency rate (%), overall acceptance rate (%) | Fully Automatic | ~60–90s |
| **E.4** | Human Question Key Verification Protocol | What is the true correctness rate of LLM-generated answer keys according to human subject matter experts? | 20 generated questions sampled from E.3 | Human expert agreement rate (%), ambiguity flag frequency, error taxonomy | **Needs Human Labels** (Sheet + script created) | Post-labelling |
| **E.5** | Aptitude Scoring & Boundary Correctness | Does the evaluation engine accurately compute overall score, accuracy %, and section scores under boundary conditions? | Programmatic submission matrix: 100% correct, 100% wrong, 50% partial, 0% unattempted, mixed skips | Difference between computed and expected mathematical scores ($0.0$ error tolerance) | Fully Automatic | ~5s |
| **F.1** | Execution Latency Benchmark | What is the response latency profile of the core platform operations? | 30 repeated runs each for: (a) Resume Parsing, (b) Full ATS Analysis, (c) LLM Question Generation & Verification | Mean, Median, 95th Percentile ($p_{95}$), Min, Max latency (seconds) | Fully Automatic | ~2–3 min |
| **F.2** | LLM Cost & Token Profiling | What is the computational and token overhead per question generation and verification round? | Prompt and completion tokens recorded during test E.3 | Average input tokens, output tokens, total tokens per accepted question, Groq API call count | Fully Automatic | ~60s |
| **G.1** | Candidate Session Isolation | Can a candidate view or mutate another candidate's stored resume report or test session? | Two distinct candidate sessions (Session 1001, Session 1002); Session 1002 attempts to access Session 1001's report and submit answers | HTTP 404/403 isolation compliance, report integrity verification | Fully Automatic | ~5s |
| **G.2** | Server-Side Test Deadline Enforcement | Does the server prevent submission of answers after the test duration has expired? | Programmatic test session submitted after `deadline + grace_period` (15s) | Final status verification (`expired`), rejection of post-deadline `save-answer` calls (HTTP 400) | Fully Automatic | ~5s |
| **G.3** | Password & Credential Security | Are candidate passwords stored using cryptographic hashes rather than plaintext? | Database inspection of newly registered candidate record | Hash algorithm validation (`bcrypt`), salt presence, entropy verification | Fully Automatic | ~5s |

---

## 3. Detailed Experimental Methodologies

### Test A.1 & A.2: Software Correctness and API Robustness
- **Objective:** Establish baseline code quality and protocol compliance.
- **Methodology:** Run the complete test suite via pytest. In addition, execute synthetic API requests against FastAPI endpoints using `TestClient` to verify that corrupt PDFs, empty strings, and missing headers produce 400/422 status codes without internal server errors (500).

### Test B.1 & B.2: Resume Parsing & Extraction Robustness
- **Objective:** Evaluate how document formatting affects extraction fidelity.
- **Dataset:** 
  - Standard single-column PDF (clean plaintext).
  - Multi-column academic/industry layout PDF.
  - Table-based DOCX with nested columns.
  - Scanned/image-only PDF (no digital text layer).
- **Measurement:** Measure extraction success, character length, and detection of 6 core sections (`skills`, `education`, `experience`, `projects`, `certifications`, `contact_info`).

### Test C.1 – C.4: ATS Scoring Dynamics
- **Determinism (C.1):** Evaluate identical resume-JD pairs across 10 iterations to verify variance $\sigma^2 = 0$.
- **Sensitivity (C.2):** Keep candidate resume constant (e.g., Backend Developer resume) and evaluate against:
  1. Senior Backend Engineer JD (Target match)
  2. Full Stack Developer JD (Moderate match)
  3. DevOps / Cloud Engineer JD (Partial match)
  4. Data Analyst JD (Low match)
  5. Content Writer / Marketing JD (Orthogonal / Negative control)
- **Ablation (C.3):** Compute scores under 4 ablation configurations:
  - No Text Similarity ($w_{\text{text}} = 0$)
  - No Skill Matching ($w_{\text{skill}} = 0$)
  - No Structure Score ($w_{\text{struct}} = 0$)
  - No Completeness Score ($w_{\text{comp}} = 0$)
  Calculate rank shifts across 10 candidate profiles.
- **Baseline Comparison (C.4):** Implement naive Jaccard overlap:
  $$\text{Jaccard}(R, JD) = \frac{|T_R \cap T_{JD}|}{|T_R \cup T_{JD}|} \times 100$$
  Analyze correlation against Prep-Pilot's ATS formula.

### Test D.1: Controlled Synthetic Skill-Gap Perturbation
- **Objective:** Objectively measure precision, recall, and F1 without subjective labeling.
- **Methodology:**
  1. Take real candidate resumes with known baseline skills.
  2. Synthetically inject a set $S_{\text{add}}$ of 5 target skills.
  3. Synthetically remove a set $S_{\text{remove}}$ of 5 existing skills.
  4. Run `SkillGapService.analyze_gap` against a JD that requires both sets.
  5. Measure:
     $$\text{Precision} = \frac{\text{True Positives}}{\text{True Positives} + \text{False Positives}}$$
     $$\text{Recall} = \frac{\text{True Positives}}{\text{True Positives} + \text{False Negatives}}$$
     $$\text{F1} = \frac{2 \cdot \text{Precision} \cdot \text{Recall}}{\text{Precision} + \text{Recall}}$$

### Test E.1 – E.5: Aptitude Module & LLM Verification
- **Selector Quota Shift (E.1):** Input 4 diverse role descriptions and log the exact integer counts allocated by `extract_jd_category_weights` and `split_counts`.
- **LLM Consistency (E.3):** Request 20 question drafts via `generate_questions`. Track:
  - Structural validation drop-off (Layer 1).
  - Blind-solve rejection drop-off (Layer 2).
  - Final acceptance rate.
- **Human Review Packets (E.4):** Export accepted question drafts into a standardized tabular review sheet (`evaluation/human_labelling/aptitude_verification_sheet.csv`) with columns: `Question ID`, `Question Text`, `Options`, `Model Answer`, `Reviewer Answer (A-D)`, `Is Ambiguous (Y/N)`, `Topic Valid (Y/N)`, `Difficulty Rating (Easy/Med/Hard)`.

### Test F.1 & F.2: Latency and Resource Benchmarks
- **Methodology:** Run 30 timed trials using Python's high-resolution `time.perf_counter()`.
- **Metrics:** Mean, median, standard deviation, and 95th percentile latency for resume parsing, ATS calculation, and LLM question generation. Log token consumption and estimated API costs.

### Test G.1 – G.3: Security & Session Isolation
- **Methodology:** Programmatic penetration test via `TestClient`:
  1. Session isolation: Attempt cross-session GET/POST requests.
  2. Server deadline enforcement: Attempt answer submission $t > \text{deadline} + 15\text{s}$.
  3. Password storage audit: Verify direct SQL query on `users` table reveals valid `$2b$` bcrypt hash strings.

---

## 4. Human Labelling Infrastructure (Pending Human Labels)

For tests requiring human judgment, the following protocols and analysis scripts will be provided in `/evaluation/human_labelling/`:
1. `ats_human_evaluation_sheet.csv`: Template for 3 independent recruiters to rate resume-JD fit on a 1–5 Likert scale.
2. `analyze_human_ats.py`: Automated analysis script calculating Spearman's $\rho$ and inter-rater agreement (Fleiss' $\kappa$). Marked **[PENDING HUMAN LABELS]**.
3. `aptitude_verification_sheet.csv`: Template for campus faculty / technical leads to verify question keys and flag ambiguity.
4. `analyze_aptitude_labels.py`: Automated analysis script calculating human rater agreement with LLM keys. Marked **[PENDING HUMAN LABELS]**.

---

## 5. Artifact Delivery Plan (Phase 3)

Upon approval of this plan, the execution phase will produce:
- `/evaluation/scripts/`: Standalone, reproducible Python test scripts for each test A.1 through G.3.
- `/evaluation/data/`: Test corpora (sample PDFs, DOCXs, JDs, synthetic perturbation datasets).
- `/evaluation/results/`: Raw JSON and CSV execution logs from every run.
- `/evaluation/results/summary.md`: Publication-ready IEEE-style tables (TABLE I to TABLE VII) containing solely empirical measurements.
- `/evaluation/README.md`: Reproduction instructions from a fresh environment.
- `/evaluation/limitations.md`: Complete documentation of testing constraints (sample size, single LLM provider, synthetic assumptions).
