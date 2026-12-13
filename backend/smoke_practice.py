import sys, types
from sqlalchemy import create_engine, Column, Integer, String, Text, JSON
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.core.database import Base

# Stand-in for Member 1's model (same columns), injected for this test only
class AptitudeQuestion(Base):
    __tablename__ = "aptitude_questions"
    id = Column(Integer, primary_key=True)
    question = Column(Text, nullable=False)
    options = Column(JSON, nullable=False)
    correct_answer = Column(String(500), nullable=False)
    category = Column(String(100), nullable=False)
    difficulty = Column(String(50), nullable=False)
    role_tags = Column(JSON)
    explanation = Column(Text)

fake = types.ModuleType("app.models.aptitude_question")
fake.AptitudeQuestion = AptitudeQuestion
sys.modules["app.models.aptitude_question"] = fake

from app.models.practice_attempt import PracticeAttempt
from app.services import practice_service as ps

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
Base.metadata.create_all(engine, tables=[AptitudeQuestion.__table__, PracticeAttempt.__table__])
db = sessionmaker(bind=engine)()

for i in range(1, 6):
    db.add(AptitudeQuestion(
        question=f"Sample SQL question number {i}: pick the right keyword?",
        options=["a", "b", "c", "d"], correct_answer="b", category="SQL", difficulty="Medium",
        role_tags=[], explanation=None if i == 5 else f"Because b is right for question {i}."))
db.commit()

S = 1
print("start_practice ->", [(q["id"], "correct_answer" in q) for q in ps.start_practice(db, S, "SQL", 3)],
      "(2nd value must be False: answer hidden)")

print("\nQ1 wrong :", ps.submit_answer(db, S, 1, "a", 30))
print("Q2 right :", ps.submit_answer(db, S, 2, "b", 25))
print("Q3 wrong :", ps.submit_answer(db, S, 3, "c", 40))
print("Q4 right :", ps.submit_answer(db, S, 4, "b", 35))
print("Q5 wrong (no stored explanation -> LLM):", ps.submit_answer(db, S, 5, "d", 50))

print("\nRetry list (expect ids 5, 3, 1):", [q["id"] for q in ps.get_retry_questions(db, S)])
print("Retry Q1 correct:", ps.submit_answer(db, S, 1, "b", 20, mode="retry")["is_correct"])
print("Retry list now (expect 5, 3):", [q["id"] for q in ps.get_retry_questions(db, S)])

a = ps.get_analysis(db, S)
print("\nAnalysis: weak =", a.weak_categories, "| overall =", a.overall_accuracy)
for r in a.recommendations:
    print(f"  [{r.priority}] {r.text} -- {r.detail}")

w = ps.start_weak_practice(db, S, 2)
print("\nWeak practice questions:", [q["id"] for q in w["questions"]])
