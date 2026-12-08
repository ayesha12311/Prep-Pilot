# Prep-Pilot System Inventory & Empirical Testability Analysis

**Evaluation Date:** October 16, 2026  
**Environment:**
- **Operating System:** Microsoft Windows 10 Pro (Build 10.0.19045)
- **CPU:** Intel(R) Core(TM) i5-6300U CPU @ 2.40GHz (2 physical cores, 4 logical threads)
- **RAM:** 15.88 GB (16,654,012 KB visible memory)
- **Python Version:** 3.13.9
- **Database:** SQLite 3 (`prep_pilot.db` / `test_prep_pilot.db`)
- **Key Installed Packages:** `fastapi` 0.141.1, `scikit-learn` 1.9.1, `pymupdf` (fitz) 1.28.2, `python-docx` 1.2.0, `sqlalchemy` 2.0.54, `bcrypt` 5.0.0, `python-jose` 3.5.0, `pytest` 9.1.1, `httpx` 0.28.1, `pydantic` 2.13.5
- **Configured LLM Provider:** Groq
  - Primary Model: `llama-3.3-70b-versatile`
  - Fallback Model: `llama-3.1-8b-instant`
  - Temperature Settings: Generation $T=0.7$, Verification $T=0.0$, Explanations $T=0.3$

---

## 1. System Module Inventory

The following table documents every module in the Prep-Pilot repository, its implementation status, execution mechanism (Deterministic vs. LLM), and exact source code evidence.

| Module / Feature | Status | Execution Mechanism | Code Evidence (File Paths) | Description & Key Characteristics |
| :--- | :--- | :--- | :--- | :--- |
| **Resume Parsing** | Implemented & Working | Deterministic | `backend/app/services/resume_parser.py`<br>`backend/app/services/text_cleaner.py`<br>`backend/app/services/section_detector.py`<br>`backend/app/services/info_extractor.py` | Supports PDF (PyMuPDF `fitz`) and DOCX (`python-docx`, paragraphs + tables). Rejects legacy `.doc`, empty, oversize (>5 MB), and corrupted files. Regex-based text cleaning and alias-based heading detection. |
| **Structured Information Extraction** | Implemented & Working | Deterministic | `backend/app/services/info_extractor.py`<br>`backend/app/services/resume_quality.py` | Extracts skills against a canonical taxonomy (100+ skills), education (degree, institution, year), experience, projects, certifications, contact info (email, phone, links). Quality audit for action verbs, quantification, and bullet metrics. |
| **Job Description Processing** | Implemented & Working | Deterministic | `backend/app/services/jd_processor.py` | Extracts required skills, preferred skills, domain keywords, minimum years of experience, and degree requirements via regex heuristics. |
| **Skill Matching Engine** | Implemented & Working | Deterministic | `backend/app/services/matching_engine.py` | Evidence-based multi-tier scoring: Skills section (+3), Experience (+2), Projects (+2), Other sections (+1). Classifies JD skills into **Matched** (evidence $\ge 2$), **Under-represented** (evidence $= 1$), or **Missing** (evidence $= 0$). |
| **ATS Scoring** | Implemented & Working | Deterministic | `backend/app/services/ats_service.py` | 4-component transparent weighted formula (sum = 1.0). See Section 2 below for exact components and weights. |
| **Skill-Gap Analysis** | Implemented & Working | Deterministic | `backend/app/services/skillgap_service.py` | Priority calculation (High/Medium/Low based on JD frequency $\ge 2$ and required status), canonical category breakdown (Languages, Frontend, Backend, Databases, Cloud, AI, Architecture, Tools), and overall coverage percentage: `(matched + 0.5 * underrep) / total_req * 100`. |
| **Resume Suggestions** | Implemented & Working | Deterministic | `backend/app/services/skillgap_service.py` (`_generate_rule_based_suggestions`) | **100% Deterministic rule-based**. Strictly avoids LLM hallucinations and fabrication; generates ethical phrasing (e.g., *"Consider highlighting ... if you have relevant experience"*). |
| **Aptitude Question Bank** | Implemented & Working | Deterministic (Storage) | `backend/app/models/aptitude_question.py`<br>`backend/app/services/aptitude_service.py`<br>`backend/app/seed_questions.py` | SQLite DB contains 32 curated seed questions across 13 categories (Quantitative, Logical, Verbal, SQL, OOP, DBMS, Programming, DSA, System Design, JavaScript, React, Networks) across Easy, Medium, Hard. Hardcoded fallback bank contains 20 core questions. |
| **Aptitude Question Selection & Weighting** | Implemented & Working | Deterministic | `backend/app/services/aptitude_weighting.py`<br>`backend/app/services/aptitude_selector.py` | Role-title hits count 3x, JD hits 1x against category keyword dictionaries. Quota allocation using largest-remainder integer distribution (`split_counts`). Target role boosts and suitability ranking based on difficulty and tags. |
| **LLM Question Generation** | Implemented & Working | LLM | `backend/app/services/llm_question_service.py`<br>`backend/app/services/llm_service.py` | Batched generation (`MAX_BATCH=6`, `MAX_ROUNDS=2`, $T=0.7$) requesting JSON output with 4 distinct options, single correct option, and detailed explanation. Invoked when question bank has a shortfall for a required category. |
| **Question Validation (Self-Consistency)** | Implemented & Working | Hybrid (Deterministic + LLM) | `backend/app/services/question_validator.py` | **Two-layer verification**: <br>1. *Structural check (deterministic)*: 15–700 chars, exactly 4 non-empty options $\le 200$ chars, no duplicates, no banned phrases ("all of the above"), exactly 1 correct answer, explanation $\ge 15$ chars.<br>2. *Blind-solve check (LLM, $T=0.0$)*: Model solves question without knowing answer key; verifies unambiguous single solution, category match, and difficulty match. |
| **Timed Test Session & Deadline Enforcement** | Implemented & Working | Deterministic | `backend/app/models/aptitude_test_session.py`<br>`backend/app/api/v1/aptitude.py` | Generates timed sessions with server-stored `start_time` and `deadline`. Enforces deadline on server with a 15-second grace window (`now > deadline + 15s` marks status as `expired`). Periodic answer persistence via `save-answer`. |
| **Test Evaluation & Scoring** | Implemented & Working | Deterministic | `backend/app/services/aptitude_service.py` (`AptitudeEvaluationService`) | Evaluates submitted answers against session questions. Computes overall score, accuracy percentage, attempted/unattempted counts, section scores, category metrics, and dynamic strengths ($\ge 75\%$) and weaknesses ($< 70\%$). |
| **Aptitude Practice & Recommendation Engine** | Implemented & Working | Deterministic | `backend/app/services/practice_service.py`<br>`backend/app/services/recommendation_service.py` | Tracks per-question student practice attempts, calculates accuracy, detects weak categories, and serves targeted practice recommendations. |
| **User Authentication & Session Management** | Implemented & Working | Deterministic | `backend/app/api/v1/auth.py`<br>`backend/app/core/security.py` | Registration, login, bcrypt password hashing (max 72 bytes truncation safety), JWT access tokens (HS256, configurable expiration), SHA-256 hashed one-time password reset tokens (30 min expiration). |
| **OAuth 2.0 Integration** | Implemented & Working | Deterministic / External API | `backend/app/api/v1/oauth.py` | Full OAuth exchange for Google, GitHub, and Microsoft Entra ID. State token verification, email extraction, user auto-provisioning, and candidate session creation. |
| **Unified Readiness Dashboard** | Implemented & Working | Deterministic | `backend/app/api/v1/dashboard.py`<br>`backend/app/services/readiness_service.py` | Aggregates ATS score, Aptitude score, and Interview score into an overall placement readiness index with dynamic weight normalization across completed modules. |
| **Interview Module** | Partially Implemented (Mock Stubs) | Deterministic (Stub) | `backend/app/api/v1/interview.py`<br>`backend/app/models/interview_report.py` | **Backend stubs only**: Endpoint `POST /interview/submit/{session_id}` calculates simple average `(content + communication + delivery) / 3.0` from manually submitted numbers. `GET /interview/report/{session_id}` retrieves the stored row. **No AI mock interviewer, no speech-to-text, no video processing, and no frontend route exists.** |
| **Interview Scheduling** | Partially Implemented (Static Seed) | Deterministic (Stub) | `backend/app/models/interviewer_availability.py`<br>`backend/app/api/v1/interview.py` | `GET /interview/slots` returns a list of mock interview slots, auto-seeding two static Jitsi Meet URLs (`meet.jit.si/prep-pilot-slot1`, `slot2`). **No booking mutation endpoint, no calendar sync, and no reminder integration.** |

---

## 2. ATS Scoring Component Breakdown (Exact Code Implementation)

As implemented in `backend/app/services/ats_service.py` (`ATS_WEIGHTS`), the ATS compatibility score is calculated using four transparent components:

$$\text{ATS Score} = (c_{\text{text}} \times 0.60) + (c_{\text{skill}} \times 0.25) + (c_{\text{struct}} \times 0.10) + (c_{\text{comp}} \times 0.05)$$

$$\sum \text{Weights} = 0.60 + 0.25 + 0.10 + 0.05 = 1.00$$

The final score is clipped to $[0.0, 100.0]$ and rounded to 1 decimal place.

### Component Details:
1. **Text Similarity ($c_{\text{text}}$, Weight = $0.60$ / $60\%$):**
   - **Method:** Scikit-learn `TfidfVectorizer(stop_words='english', min_df=1)` fit across resume text and job description text.
   - **Calculation:** Cosine similarity scaled to $0 - 100$: `round(float(sim) * 100, 2)`.
   - **Properties:** Deterministic NLP baseline; sensitive to overall vocabulary and domain overlap.

2. **Skill Match ($c_{\text{skill}}$, Weight = $0.25$ / $25\%$):**
   - **Method:** Compares extracted resume skills with JD required skills.
   - **Scoring formula:**
     $$\text{Score} = \min\left(\frac{N_{\text{matched}} + 0.4 \times N_{\text{underrepresented}}}{N_{\text{matched}} + N_{\text{missing}} + N_{\text{underrepresented}}} \times 100, 100\right)$$
   - **Properties:** Grants full credit ($1.0$) for fully matched skills, partial credit ($0.4$) for under-represented skills, and zero ($0.0$) for missing skills.

3. **Resume Structure ($c_{\text{struct}}$, Weight = $0.10$ / $10\%$):**
   - **Method:** Evaluates presence of 5 canonical sections: `{"skills", "education", "experience", "projects", "summary"}`.
   - **Scoring formula:** $\frac{\text{Found Sections}}{5} \times 100$ ($20$ points per detected section).
   - **Fresher Fairness Adjustment:** If the `experience` section is absent but `projects` is present, `projects` substitutes for `experience` so that campus students/freshers are not unfairly penalized.

4. **Completeness ($c_{\text{comp}}$, Weight = $0.05$ / $5\%$):**
   - **Method:** 4 binary checks ($25$ points each, max score 4 scaled to 100):
     - Valid email detected via regex (`[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}`).
     - Valid phone number detected via regex.
     - Resume character count $\ge 100$ characters.
     - At least 3 distinct resume sections detected.

---

## 3. Overall Placement Readiness Formula

As implemented in `backend/app/services/readiness_service.py` (`ReadinessService.calculate_overall_readiness`):

$$\text{Overall Readiness Score} = \frac{\sum (S_i \times W_i)}{\sum W_i}$$

Where active weights are assigned dynamically based on completed modules:
- $\text{ATS Score } (S_{\text{ats}}): W = 0.40$
- $\text{Aptitude Score } (S_{\text{apt}}): W = 0.30$
- $\text{Interview Score } (S_{\text{int}}): W = 0.30$

If a student has only completed Resume Analysis and Aptitude, $\sum W_i = 0.4 + 0.3 = 0.7$, and the score is normalized by $0.70$.

---

## 4. LLM vs. Deterministic Architecture Breakdown

| Subsystem | Deterministic Components | LLM-Powered Components | LLM Provider & Default Model |
| :--- | :--- | :--- | :--- |
| **Resume & ATS Engine** | • Document text parsing (PyMuPDF, docx)<br>• Text normalisation and cleaning<br>• Section heading detection<br>• Structured info extraction (canonical taxonomy)<br>• TF-IDF cosine similarity<br>• Skill matching & evidence scoring<br>• ATS weighted scoring<br>• Quality heuristics<br>• Ethical resume suggestions | *None* (100% Deterministic) | N/A |
| **Aptitude Engine** | • Curated question bank queries<br>• Keyword/role weighting (`weights_for`)<br>• Integer slot distribution (`split_counts`)<br>• Test session timing & deadline checks<br>• Answer evaluation & scoring<br>• Weak category recommendation rules<br>• Layer 1 structural draft validator | • Category shortfall question generation (`generate_questions`)<br>• Layer 2 blind-solve verification (`verify_batch`)<br>• Dynamic question explanation generation (`get_or_generate_explanation`) | **Groq**<br>Model: `llama-3.3-70b-versatile`<br>Fallback: `llama-3.1-8b-instant`<br>*(Gemini / OpenRouter / Ollama adapters also implemented)* |
| **Auth & Security** | • Bcrypt password hashing<br>• JWT encoding/decoding (HS256)<br>• SHA-256 token hashing<br>• State token verification | *None* (100% Deterministic) | N/A |
| **Dashboard** | • Combined readiness calculation<br>• Practice summary aggregation | *None* (100% Deterministic) | N/A |
| **Interview Module** | • Simple average calculation $(C+C+D)/3$<br>• Static slot seeding | *None* (Stub only; AI interviewer not implemented) | N/A |

---

## 5. Existing Automated Test Suite Analysis

Execution command: `pytest -v`  
Execution result: **166 Passed, 0 Failed, 0 Skipped** (Elapsed time: 25.71s)

### Test Breakdown by Module:

| Test File | Test Count | Status | Functional Scope Covered |
| :--- | :---: | :---: | :--- |
| `tests/test_ats_scoring.py` | 49 | 49 Passed | Individual ATS component sub-scores, weight assertions, freshener fairness (project-experience substitution), missing section penalties, TF-IDF cosine similarity edge cases, deterministic repeat scoring, and keyword extraction. |
| `tests/test_resume_analysis_api.py` | 29 | 29 Passed | Multipart resume uploads (PDF/DOCX), stored candidate profile analysis, SHA-256 content hash validation, stale report suppression upon resume/JD edits, candidate session isolation, and error handling for missing inputs. |
| `tests/test_oauth_providers.py` | 20 | 20 Passed | Google, GitHub, and Microsoft OAuth 2.0 flows, mock state token verification, user account auto-linking, claims parsing, and collision prevention. |
| `tests/test_aptitude_questions.py` | 13 | 13 Passed | REST CRUD endpoints for aptitude question bank, query filtering by category, difficulty, and role tags, and payload validation. |
| `tests/test_resume_parser.py` | 13 | 13 Passed | PyMuPDF PDF extraction, python-docx paragraph and table extraction, file validation (empty files, size limits >5MB, rejection of legacy `.doc` files, and unreadable/corrupted files). |
| `tests/test_aptitude_engine.py` | 11 | 11 Passed | JD category weighting logic, integer question quota distribution, role boosts, aptitude selector hybrid fallback, and session test initialization. |
| `tests/test_aptitude_evaluation.py` | 11 | 11 Passed | Answer evaluation engine, accuracy percentages, handling of zero attempts and partial submissions, dynamic strengths and weaknesses derivation, and category-level scoring. |
| `tests/test_skill_gap.py` | 10 | 10 Passed | Skill gap classification (matched, missing, underrepresented), priority calculation (High/Medium/Low), category breakdown, coverage percentage formula, and end-to-end API integration. |
| `tests/test_auth.py` | 8 | 8 Passed | Registration, login, bcrypt verification, JWT generation, password-reset token generation, SHA-256 hash storage, 30-minute expiry enforcement, and single-use invalidation. |
| `tests/test_e2e_flow.py` | 2 | 2 Passed | End-to-end user journey: User registration $\to$ Profile setup $\to$ Resume parsing & ATS analysis $\to$ Aptitude test generation $\to$ Submission & evaluation $\to$ Mock interview submission $\to$ Unified Dashboard readiness calculation. |
| **Total** | **166** | **166 Passed** | **Full system regression suite passing without failures.** |

---

## 6. What Can and Cannot Be Empirically Tested in the Current Codebase

### What CAN be honestly and empirically tested:
1. **Software Correctness & Regressions:** Complete 166-test suite execution and validation against current codebase.
2. **API Input Validation & Error Handling:** Valid and invalid file formats, oversized payloads, corrupted PDFs, missing JD, missing profile data, expired JWTs, invalid reset tokens.
3. **Resume Parsing Robustness:** Text extraction success rate, table extraction, and structured field extraction across single-column, two-column, table-based, and scanned/image-only PDFs and DOCXs.
4. **ATS Scoring Behavioral Dynamics:**
   - **Determinism:** Verifying identical scores across repeated runs with identical inputs.
   - **Sensitivity:** Quantifying score variance and shift when testing the same resume against diverse role JDs (Frontend, Backend, DevOps, Data Analyst).
   - **Component Ablation:** Measuring score degradation and rank shift when systematically disabling text similarity, skill match, structure, or completeness.
   - **Baseline Comparison:** Comparing ATS score against a naive keyword-overlap baseline across identical inputs.
5. **Skill-Gap Perturbation Test (SYNTHETIC):** Controlled perturbation benchmark where known skills are injected or removed from real resumes, measuring empirical Precision, Recall, and F1 of the gap detector.
6. **Aptitude Selector JD Weighting:** Measuring domain category shift across varied JDs (e.g., verifying whether Backend JDs shift category distribution toward SQL/System Design vs. Data Analyst shifting to Quant/DBMS).
7. **Aptitude Question Bank Sizing:** Auditing the exact question count, category distribution, and difficulty levels in the repository.
8. **LLM Question Generation & Self-Consistency Verification:** Generating a controlled sample of questions via the configured LLM, recording Layer 1 structural pass rate, and Layer 2 blind-solve verification pass rate.
9. **Scoring Correctness:** Submitting programmatic answer matrices with known correct/incorrect keys to verify exact mathematical score and category accuracy.
10. **System Execution Latency:** Benchmarking runtime latency for resume parsing, ATS analysis, and LLM question generation over repeated runs (mean, median, p95).
11. **Security & Session Isolation:** Verifying that Session A cannot access or mutate Session B reports, verifying that test submissions after deadlines are marked expired, and verifying bcrypt password hashing.

### What CANNOT be tested as implemented (and must be reported as Not Implemented):
1. **Automated AI Mock Interviewer:** There is no speech-to-text, audio analysis, or LLM-driven interviewer implemented in the codebase.
2. **Automated Interview Evaluation:** The `/interview/submit` endpoint only accepts pre-computed integer scores from an external client; it does not evaluate candidate answers.
3. **Live Interview Booking / Calendar Scheduling:** The `/interview/slots` endpoint is a static read-only stub; there is no appointment booking mutation or calendar sync logic.
4. **Human Label Correlation (without human raters):** Real human rater correlation (e.g., human-graded resume quality or human verification of LLM answer keys) cannot be simulated or automated with fake labels. Evaluation data collection sheets and analysis scripts must be prepared, with results marked *"Pending human labels"*.
