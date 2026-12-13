from app.schemas.aptitude_questions import AnswerRecord
from app.services.recommendation_service import analyze_records, analyze_section_scores

def make(cat, diff, flags, t=40):
    return [AnswerRecord(question_id=i, category=cat, difficulty=diff,
                         is_correct=bool(f), time_taken_seconds=t) for i, f in enumerate(flags)]

records = (
    make("SQL", "Medium", [0, 0, 1, 0])            # 25%  -> weak
    + make("Logical Reasoning", "Easy", [1, 0, 1, 0, 1, 0])  # 50% -> weak
    + make("Quantitative", "Easy", [1] * 8)        # 100% -> strong
    + make("Verbal", "Easy", [1, 1])               # only 2 answers -> insufficient data
)

a = analyze_records(records)
print(f"Overall: {a.overall_accuracy}% over {a.total_attempted} questions")
print("Weak:", a.weak_categories, "| Strong:", a.strong_categories)
for c in a.categories:
    print(f"  {c.name:20} {c.accuracy:5.1f}%  ({c.correct}/{c.attempted})  {c.status}")
print("\nRecommendations:")
for r in a.recommendations:
    print(f"  [{r.priority}] {r.text}  -- {r.detail}")

print("\n--- section-score fallback ---")
b = analyze_section_scores({"quant": 82, "logical": 48, "verbal": 71, "technical": 35})
print("Weak:", b.weak_categories)
for r in b.recommendations:
    print(f"  [{r.priority}] {r.text}  -- {r.detail}")
