"""
Analysis script for Human Recruiter Evaluation of ATS Compatibility Scores
Calculates:
1. Spearman Rank Correlation (rho) between Model ATS Score and Human Rater Consensus
2. Pearson Correlation (r)
3. Inter-Rater Reliability: Cohen's Quadratic Weighted Kappa (kappa) between Raters 1, 2, and 3
"""

import csv
import os
import sys
import numpy as np
from scipy.stats import spearmanr, pearsonr
from sklearn.metrics import cohen_kappa_score

SHEET_PATH = os.path.join(os.path.dirname(__file__), "ats_human_evaluation_sheet.csv")

def analyze():
    if not os.path.exists(SHEET_PATH):
        print(f"Error: {SHEET_PATH} not found.")
        sys.exit(1)

    model_scores = []
    r1_scores = []
    r2_scores = []
    r3_scores = []
    consensus_scores = []

    with open(SHEET_PATH, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            try:
                m_score = float(row["Model_ATS_Score"])
                r1 = float(row["Rater_1_Score_1to5 [PENDING]"])
                r2 = float(row["Rater_2_Score_1to5 [PENDING]"])
                r3 = float(row["Rater_3_Score_1to5 [PENDING]"])
                model_scores.append(m_score)
                r1_scores.append(r1)
                r2_scores.append(r2)
                r3_scores.append(r3)
                consensus_scores.append((r1 + r2 + r3) / 3.0)
            except (ValueError, KeyError):
                pass

    if len(model_scores) < 5:
        print("[STATUS: PENDING HUMAN LABELS]")
        print("Please fill in columns 'Rater_1_Score_1to5', 'Rater_2_Score_1to5', and 'Rater_3_Score_1to5' in ats_human_evaluation_sheet.csv.")
        print(f"Currently parsed valid rated rows: {len(model_scores)} (need at least 5 to calculate correlation).")
        return

    # Calculate metrics
    s_corr, s_pval = spearmanr(model_scores, consensus_scores)
    p_corr, p_pval = pearsonr(model_scores, consensus_scores)
    
    # Inter-rater reliability (quadratic weighted kappa between pairs)
    k12 = cohen_kappa_score(np.round(r1_scores), np.round(r2_scores), weights="quadratic")
    k23 = cohen_kappa_score(np.round(r2_scores), np.round(r3_scores), weights="quadratic")
    k13 = cohen_kappa_score(np.round(r1_scores), np.round(r3_scores), weights="quadratic")
    mean_kappa = (k12 + k23 + k13) / 3.0

    print("=== Human Evaluation of ATS Score Results ===")
    print(f"Rated Sample Size (N): {len(model_scores)}")
    print(f"Spearman Rank Correlation (rho): {s_corr:.3f} (p={s_pval:.4f})")
    print(f"Pearson Correlation (r): {p_corr:.3f} (p={p_pval:.4f})")
    print(f"Inter-Rater Agreement (Mean Weighted Cohen's Kappa): {mean_kappa:.3f}")

if __name__ == "__main__":
    analyze()
