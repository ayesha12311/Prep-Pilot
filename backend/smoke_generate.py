import logging
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

from app.services.llm_question_service import generate_questions

JD = """Backend Developer. Requirements: Python, FastAPI, PostgreSQL, SQL query optimization,
REST API design, basic system design, Git. Good problem-solving skills."""

for cat, n, diff in [("SQL", 3, "Medium"), ("Quantitative", 2, "Easy")]:
    print(f"\n===== {cat} / {diff} / want {n} =====")
    for d in generate_questions(cat, n, diff, role="Backend Developer", jd_text=JD):
        print("Q:", d.question)
        for o in d.options:
            print("   ", "->" if o == d.correct_answer else "  ", o)
        print("   why:", d.explanation, "\n")