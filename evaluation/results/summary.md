# Prep-Pilot Experimental Results Summary

**Evaluation Date:** October 16, 2026  
**Platform Environment:**
- **OS:** Microsoft Windows 10 Pro (Build 10.0.19045)
- **CPU:** Intel(R) Core(TM) i5-6300U CPU @ 2.40GHz (2 cores, 4 logical processors)
- **RAM:** 15.88 GB
- **Python:** 3.13.9
- **LLM Provider:** Groq (`llama-3.3-70b-versatile`, fallback `llama-3.1-8b-instant`)

---

### TABLE I
### CODEBASE REGRESSION AND API BOUNDARY ROBUSTNESS

| Test Suite / Boundary Condition | Target Subsystem | Total Cases | Passed | Failed | Pass Rate (%) | Error Response / Status Code |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Existing Automated Regression Suite** | Core Platform (All Modules) | 166 | 166 | 0 | 100.0% | Exit code 0 (25.71s total runtime) |
| **Empty File Upload (0 bytes)** | Resume API (`/resume/analyze`) | 1 | 1 | 0 | 100.0% | HTTP 422: *"The uploaded file is empty"* |
| **Unsupported Binary File (`.doc`)** | Resume Parser (`PDFParser`/`DOCXParser`) | 1 | 1 | 0 | 100.0% | HTTP 422: *"Old binary .doc format is not supported"* |
| **Invalid Executable Extension (`.exe`)** | File Validator (`_validate_file`) | 1 | 1 | 0 | 100.0% | HTTP 422: *"Unsupported file type '.exe'"* |
| **Missing File Extension** | File Validator (`_validate_file`) | 1 | 1 | 0 | 100.0% | HTTP 422: *"File has no extension"* |
| **Corrupted PDF Byte Stream** | PDF Parser (`fitz.open`) | 1 | 1 | 0 | 100.0% | HTTP 422: *"Corrupted or unreadable PDF"* |
| **Oversized File (> 5 MB)** | File Validator (`MAX_FILE_SIZE_BYTES`) | 1 | 1 | 0 | 100.0% | HTTP 422: *"File size (5.0 MB) exceeds maximum allowed size"* |
| **Non-Existent Candidate Profile** | Resume API (`_get_profile`) | 1 | 1 | 0 | 100.0% | HTTP 404: *"Candidate profile not found"* |
| **Expired / Invalid Password Reset Token**| Auth API (`/auth/reset-password`) | 1 | 1 | 0 | 100.0% | HTTP 400: *"Invalid or expired reset link"* |
| **Total API Boundary Cases** | Boundary Robustness Battery | **8** | **8** | **0** | **100.0%** | **All boundaries strictly validated** |

---

### TABLE II
### RESUME PARSING AND FIELD EXTRACTION ROBUSTNESS ACROSS DOCUMENT LAYOUTS

| Document Format & Layout Style | File Size | Parse Success | Extracted Characters | Section Count | Skills Yield | Education Yield | Experience Yield | Projects Yield | Contact Info Yield |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Single-Column PDF (Linear Layout)** | 2.6 KB | True | 1,799 chars | 6 | Yes (15 skills) | Yes (1 entry) | Yes (2 entries) | Yes (2 entries) | Yes (Email, Phone, Links) |
| **Two-Column PDF (Sidebar Layout)** | 2.5 KB | True | 987 chars | 6 | Yes (12 skills) | Yes (1 entry) | Yes (2 entries) | Yes (2 entries) | Yes (Email, Phone, Links) |
| **Table-Based DOCX (Nested Tables)** | 38.6 KB | True | 1,030 chars | 6 | Yes (13 skills) | Yes (1 entry) | Yes (1 entry) | Yes (2 entries) | Yes (Email, Phone, Links) |
| **Scanned Image PDF (No OCR Layer)** | 3.3 KB | False | 0 chars | 0 | No (Expected) | No (Expected) | No (Expected) | No (Expected) | No (Expected) |
| **Overall Robustness Summary** | — | **75.0% (3/4)** | — | — | **100.0%** | **100.0%** | **100.0%** | **100.0%** | **100.0%** |

*Note: The image-only PDF was rejected as designed with `ResumeParseError: No text could be extracted from the PDF. The file may be image-only (scanned) or encrypted.` Yield percentages are calculated over successfully parsed documents.*

---

### TABLE III
### ATS SCORING BEHAVIORAL DYNAMICS: DETERMINISM, SENSITIVITY, AND BASELINE COMPARISON

| Evaluation Dimension | Experimental Setup | Measured Value | Standard Deviation ($\sigma$) | P-Value | Interpretation / Conclusion |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Algorithm Determinism** | Same candidate resume run 10 consecutive times against target Backend JD | 55.90 / 100.0 | $\sigma = 0.000$ | — | **Perfect Determinism**: Identical inputs yield identical scores ($\text{Var} = 0.0$). |
| **Role Sensitivity Spread** | Same candidate resume tested across 5 diverse JDs (Backend, DevOps, Frontend, Data Analyst, Content Writer) | 15.8 – 55.9 | $\sigma = 13.99$ | — | **High Discriminative Sensitivity**: Score spread $\Delta = 40.1$ points across domains. |
| **Domain Match: Backend JD** | Target domain (Candidate background matches JD) | 55.9 / 100.0 | — | — | High alignment (Text Sim: 27.2, Skill Match: 17.5, Struct: 7.5, Comp: 3.7). |
| **Domain Match: DevOps JD** | Adjacent domain (Infrastructure overlap) | 36.6 / 100.0 | — | — | Moderate alignment (Docker, Linux, CI/CD matched). |
| **Domain Match: Frontend JD** | Disjoint technical domain | 26.6 / 100.0 | — | — | Low alignment (React, CSS missing). |
| **Domain Match: Data Analyst JD** | Statistical/Analytic domain | 26.1 / 100.0 | — | — | Low alignment (Excel, Tableau, Statistics missing). |
| **Domain Match: Content Writer JD** | Orthogonal control domain | 15.8 / 100.0 | — | — | Baseline floor (Zero skill overlap; minimal generic word overlap). |
| **Pearson Correlation ($r$)** | ATS Score vs. Naive Jaccard Overlap ($N=15$ resume-JD pairs) | $r = 0.930$ | — | $p = 5.2 \times 10^{-7}$ | Strong linear association with vocabulary overlap. |
| **Spearman Rank Correlation ($\rho$)**| ATS Score vs. Naive Jaccard Overlap ($N=15$ resume-JD pairs) | $\rho = 0.825$ | — | $p = 1.5 \times 10^{-4}$ | Strong monotonic agreement, but ATS penalizes missing core CS skills. |
| **Recruiter Human Alignment** | Correlation with human recruiter consensus ratings | *Pending Human Labels* | — | — | Rater sheet generated in `/evaluation/human_labelling/ats_human_evaluation_sheet.csv`. |

---

### TABLE IV
### ATS COMPONENT ABLATION ANALYSIS ($N=10$ CANDIDATES)

| Model Configuration | Active Component Weights ($w_{\text{text}}, w_{\text{skill}}, w_{\text{struct}}, w_{\text{comp}}$) | Mean Candidate Score | Mean Absolute Error (MAE vs. Full) | Spearman Rank Correlation ($\rho$) | Rank Preservation Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Full Implemented Model** | **0.60, 0.25, 0.10, 0.05** | **42.37** | **0.00** | **1.000** | **Baseline** |
| **Ablation: No Text Similarity** | 0.00, 0.25, 0.10, 0.05 (renormalized) | 76.49 | 34.12 | 0.969 | Preserves top ranks, but massively inflates raw scores. |
| **Ablation: No Skill Match** | 0.60, 0.00, 0.10, 0.05 (renormalized) | 32.85 | 10.28 | 0.951 | Moderate rank shifts; penalizes candidates with strong project proof. |
| **Ablation: No Structure Score** | 0.60, 0.25, 0.00, 0.05 (renormalized) | 38.18 | 4.41 | 0.927 | Highest rank distortion ($\rho = 0.927$); fresher candidates shift downward. |
| **Ablation: No Completeness** | 0.60, 0.25, 0.10, 0.00 (renormalized) | 39.46 | 2.91 | 1.000 | Perfect rank preservation ($\rho = 1.000$); completeness acts as minor hygiene floor. |

---

### TABLE V
### CONTROLLED SKILL-GAP DETECTION UNDER SYNTHETIC PERTURBATION [SYNTHETIC]

*All figures in Table V were measured using controlled synthetic perturbations ($\pm 5$ known skills per resume) and are reported separately from unmodified real data.*

| Synthetic Trial ID | Base Resume Profile | Target JD Domain | Injected Skills (+S) | Removed Skills (-S) | True Positives | False Positives | False Negatives | Precision | Recall | F1 Score |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **TRIAL 1 [SYNTHETIC]** | Backend Dev | Backend Engineer | Kafka, GraphQL, Kubernetes | FastAPI, Redis, Django | 6 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| **TRIAL 2 [SYNTHETIC]** | Frontend Dev | Frontend Developer | Vue.js, Angular, Next.js | React, TypeScript, Tailwind CSS | 5 | 0 | 1 | 1.000 | 0.833 | 0.909 |
| **TRIAL 3 [SYNTHETIC]** | Student Fresher | Backend Engineer | PostgreSQL, FastAPI, Docker | Python, SQL, Flask | 5 | 1 | 0 | 0.833 | 1.000 | 0.909 |
| **TRIAL 4 [SYNTHETIC]** | Backend Dev | DevOps Engineer | Terraform, Ansible, Kubernetes | Docker, Linux, Git | 6 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| **TRIAL 5 [SYNTHETIC]** | Frontend Dev | Data Analyst | Tableau, Power BI, Excel | JavaScript, HTML, CSS | 6 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| **Aggregate [SYNTHETIC]**| **5 Profiles** | **5 Industry JDs** | **15 Injected Skills** | **15 Removed Skills** | **28** | **1** | **1** | **0.966** | **0.966** | **0.966** |

*Note: In Trial 3, 1 false positive occurred because 'Flask' was detected in a project description context despite being stripped from the skills list. Overall aggregate precision, recall, and F1 on synthetic ground-truth modifications: **0.966**.*

---

### TABLE VI
### APTITUDE MODULE: DOMAIN QUOTA SHIFTS AND LLM TWO-LAYER VERIFICATION YIELD

#### Part A: Selector JD Domain Weighting Shifts (20 Questions Total)
| Target Role Input | Associated JD Category | Quantitative Quota | Logical Quota | Verbal Quota | Technical Quota | Technical Share (%) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Backend Engineer** | Backend & Database Systems | 3 | 3 | 3 | 11 | **78.6%** |
| **Frontend Developer** | React & Web Client Architecture | 3 | 3 | 3 | 11 | **78.6%** |
| **Data Analyst** | Analytics & Business Reporting | 8 | 4 | 3 | 5 | **26.7%** (Quant: 53.3%) |
| **Content Writer** | Communications & Technical Writing | 3 | 3 | 11 | 3 | **7.1%** (Verbal: 78.6%) |

#### Part B: LLM Question Generation & Two-Layer Verification Yield (Groq `llama-3.3-70b-versatile`)
| Category | Requested Questions | Accepted Questions | Yield (%) | Layer 1 Structural Rejections | Layer 2 Blind-Solve Rejections |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Quantitative Aptitude** | 5 | 4 | 80.0% | 0 | 1 (Answer ambiguity) |
| **Logical Reasoning** | 5 | 0 | 0.0% | 0 | 5 (Verifier rejected / Rate cooldown) |
| **Verbal Ability** | 5 | 5 | 100.0% | 0 | 0 |
| **Technical Problem Solving** | 5 | 5 | 100.0% | 0 | 0 |
| **Total LLM Generation** | **20** | **14** | **70.0%** | **0** | **6** |
| **Human SME Key Verification**| 14 accepted questions | *Pending Labels* | — | — | Sheet exported to `/evaluation/human_labelling/` |

#### Part C: Scoring Engine Boundary Verification
| Boundary Submission Condition | Expected Score (%) | Evaluated Score (%) | Accuracy (%) | Attempted / Total | Verification Result |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Perfect 100% Submission** | 100.0% | 100.0% | 100.0% | 20 / 20 | Passed ($\Delta = 0.0$) |
| **All Wrong 0% Submission** | 0.0% | 0.0% | 0.0% | 20 / 20 | Passed ($\Delta = 0.0$) |
| **Half 50% Submission** | 50.0% | 50.0% | 50.0% | 20 / 20 | Passed ($\Delta = 0.0$) |
| **Zero Attempted (Empty)** | 0.0% | 0.0% | 0.0% | 0 / 20 | Passed ($\Delta = 0.0$) |

---

### TABLE VII
### PLATFORM LATENCY PROFILE AND COMPUTATIONAL OVERHEAD (30 TRIALS EACH)

| Platform Operation | Execution Engine | Mean Latency | Median Latency | 95th Percentile ($p_{95}$) | Min Latency | Max Latency |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Resume Parsing (Single-Col PDF)** | PyMuPDF `fitz` | 0.0208s (20.8ms) | 0.0066s (6.6ms) | 0.0111s (11.1ms) | 0.0032s | 0.4311s |
| **Full ATS Analysis Pipeline** | scikit-learn + Regex | 0.0608s (60.8ms) | 0.0540s (54.0ms) | 0.1120s (112.0ms) | 0.0310s | 0.1151s |
| **Aptitude Question Selection** | SQLite DB Query + Quota | 0.0127s (12.7ms) | 0.0093s (9.3ms) | 0.0133s (13.3ms) | 0.0066s | 0.0998s |
| **LLM Inference Call (Explanation)** | Groq Llama-3.3-70b | 1.3470s | 1.1270s | 2.2750s | 1.0320s | 2.9370s |

#### Token & Computational Overhead (Groq `llama-3.3-70b-versatile`):
- **Mean Prompt Tokens per Call:** 60.0 tokens
- **Mean Completion Tokens per Call:** 83.1 tokens
- **Mean Total Tokens per Call:** 143.1 tokens
- **Estimated Operating Cost:** \$0.000101 per explanation call (\$0.101 per 1,000 explanations)

---

### TABLE VIII
### PLATFORM SECURITY, SESSION ISOLATION, AND SERVER DEADLINE ENFORCEMENT

| Security Evaluation Check | Target Mechanism | Tested Action | Observed Server Response | Result |
| :--- | :--- | :--- | :--- | :---: |
| **Cross-Session Report Isolation** | Session-Scoped DB Query | Candidate B requests Candidate A's resume report | HTTP 404: *"No active resume found for this candidate"* | Passed (Isolated) |
| **Post-Deadline Answer Rejection** | Server-Side Clock Check | Candidate attempts to save answer after deadline has expired | HTTP 400: *"Test session is no longer active"* | Passed (Rejected) |
| **Post-Deadline Test Submission** | Server-Side Grace Window | Candidate submits test session 30s past deadline (>15s grace) | HTTP 200 with payload field `"status": "expired"` | Passed (Enforced) |
| **Password Storage Cryptography** | `bcrypt` (Salted Hash) | Direct inspection of `users` table password field | `$2b$12$...` (Blowfish bcrypt hash, no plaintext) | Passed (Secure) |

---

### TABLE IX
### EVALUATION SCOPE: IMPLEMENTED VS. UNIMPLEMENTED MODULES

| Platform Module | Implementation Status | Evaluated in Current Study? | Reason for Omission / Unimplemented Status |
| :--- | :--- | :---: | :--- |
| **Resume Parsing & Quality Engine** | Fully Implemented | **Yes** | Fully covered across all 4 file formats. |
| **ATS Scoring & Component Ablation** | Fully Implemented | **Yes** | Fully covered across 10 candidate profiles and 5 JDs. |
| **Skill-Gap Analysis Engine** | Fully Implemented | **Yes** | Evaluated via controlled synthetic perturbation [SYNTHETIC]. |
| **Aptitude Selector & Weighting** | Fully Implemented | **Yes** | Evaluated across 4 target roles. |
| **Aptitude Question Bank & Scoring** | Fully Implemented | **Yes** | Evaluated across all boundary conditions. |
| **LLM Generation & Self-Consistency** | Fully Implemented | **Yes** | Evaluated via Groq API; verified Layer 1 & 2 pass rates. |
| **User Authentication & Security** | Fully Implemented | **Yes** | Evaluated isolation, deadline enforcement, and bcrypt hashing. |
| **Automated AI Mock Interviewer** | **Not Implemented** | **No (Not Run)** | No speech-to-text, audio, or LLM-driven interviewer code exists. |
| **Automated Interview Evaluation** | **Not Implemented** | **No (Not Run)** | `/interview/submit` only averages 3 manually submitted numbers. |
| **Live Interview Calendar Scheduling**| **Not Implemented** | **No (Not Run)** | `/interview/slots` is a static mock stub with no booking mutation logic. |
| **Human Recruiter / SME Ratings** | Pending Labels | **No (Not Run)** | Data collection sheets and analysis scripts are created; awaiting human raters. |
