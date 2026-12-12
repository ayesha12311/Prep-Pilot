"""
Analysis script for Human SME Verification of LLM-Generated Question Answer Keys
Calculates:
1. SME vs Model Answer Key Agreement Rate (%)
2. Ambiguity Rate (%) flagged by reviewers
3. Category Fit & Difficulty Fit Agreement Rate (%)
4. Cohen's Kappa between Model Answer and SME Consensus Choice
"""

import csv
import os
import sys
from sklearn.metrics import cohen_kappa_score

SHEET_PATH = os.path.join(os.path.dirname(__file__), "aptitude_verification_sheet.csv")

def analyze():
    if not os.path.exists(SHEET_PATH):
        print(f"Error: {SHEET_PATH} not found.")
        sys.exit(1)

    total_rows = 0
    filled_rows = 0
    model_choices = []
    human_choices = []
    ambiguous_flags = []
    category_fit_flags = []
    difficulty_fit_flags = []

    with open(SHEET_PATH, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            total_rows += 1
            h_choice = row.get("Human_Correct_Option (A-D) [PENDING]", "").strip().upper()
            if h_choice in ("A", "B", "C", "D"):
                filled_rows += 1
                # Extract model option letter
                m_ans = row.get("Model_Correct_Answer", "").strip()
                opts = [row.get("Option_A", "").strip(), row.get("Option_B", "").strip(), row.get("Option_C", "").strip(), row.get("Option_D", "").strip()]
                m_letter = "A"
                for i, o in enumerate(opts):
                    if o.lower() == m_ans.lower():
                        m_letter = chr(65 + i)
                        break
                model_choices.append(m_letter)
                human_choices.append(h_choice)
                
                amb = row.get("Is_Ambiguous (Y/N) [PENDING]", "").strip().upper() == "Y"
                ambiguous_flags.append(amb)
                
                cat_fit = row.get("Category_Fit (Y/N) [PENDING]", "").strip().upper() == "Y"
                category_fit_flags.append(cat_fit)
                
                diff_fit = row.get("Difficulty_Fit (Y/N) [PENDING]", "").strip().upper() == "Y"
                difficulty_fit_flags.append(diff_fit)

    if filled_rows == 0:
        print("[STATUS: PENDING HUMAN LABELS]")
        print("Please have human reviewers complete the columns in aptitude_verification_sheet.csv.")
        print(f"Total exported questions waiting for labels: {total_rows}")
        return

    agreement = sum(1 for m, h in zip(model_choices, human_choices) if m == h)
    agreement_rate = (agreement / filled_rows) * 100.0
    ambiguity_rate = (sum(ambiguous_flags) / filled_rows) * 100.0
    cat_fit_rate = (sum(category_fit_flags) / filled_rows) * 100.0
    diff_fit_rate = (sum(difficulty_fit_flags) / filled_rows) * 100.0
    kappa = cohen_kappa_score(model_choices, human_choices)

    print("=== Human SME Verification of LLM Questions ===")
    print(f"Total Evaluated Questions: {filled_rows} / {total_rows}")
    print(f"Model-SME Answer Agreement Rate: {agreement_rate:.1f}% ({agreement}/{filled_rows})")
    print(f"Cohen's Kappa (Agreement): {kappa:.3f}")
    print(f"Ambiguity Rate: {ambiguity_rate:.1f}%")
    print(f"Category Alignment Rate: {cat_fit_rate:.1f}%")
    print(f"Difficulty Alignment Rate: {diff_fit_rate:.1f}%")

if __name__ == "__main__":
    analyze()
