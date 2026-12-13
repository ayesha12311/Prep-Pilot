from fastapi.testclient import TestClient
from sqlalchemy import create_engine, Column, Integer, String, Text, JSON
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import database
from app.core.database import get_db
Base = database.Base
import app.models  # registers PracticeAttempt etc.


class FakeQ(Base):
    __tablename__ = "aptitude_questions"
    __table_args__ = {"extend_existing": True}
    id = Column(Integer, primary_key=True)
    question = Column(Text)
    options = Column(JSON)
    correct_answer = Column(String)
    category = Column(String)
    difficulty = Column(String)
    role_tags = Column(JSON)
    explanation = Column(Text)


# make the services use the stand-in model
import app.services.llm_question_service as lqs
import app.services.practice_service as ps
lqs._question_model = lambda: FakeQ
ps._question_model = lambda: FakeQ

from app.main import app

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
Base.metadata.create_all(engine)
Session = sessionmaker(bind=engine)

db = Session()
for i in range(6):
    db.add(FakeQ(question=f"What is {i}+{i}?", options=[str(2*i), str(2*i+1), str(2*i+2), str(2*i+3)],
                 correct_answer=str(2*i), category="Quantitative", difficulty="Easy",
                 role_tags=[], explanation=f"{i}+{i} equals {2*i}."))
db.commit(); db.close()


def override():
    s = Session()
    try:
        yield s
    finally:
        s.close()

app.dependency_overrides[get_db] = override
c = TestClient(app)
P = "/api/v1/aptitude/practice"

r = c.post(f"{P}/start", json={"session_id": 1, "category": "Quantitative", "count": 4})
print("START", r.status_code, [q["id"] for q in r.json()])
assert r.status_code == 200 and len(r.json()) == 4
assert "correct_answer" not in r.json()[0], "answer leaked!"
ids = [q["id"] for q in r.json()]

def ans(qid, text, mode="practice"):
    return c.post(f"{P}/answer", json={"session_id": 1, "question_id": qid,
                  "selected_answer": text, "time_taken_seconds": 12, "mode": mode})

# q1 wrong, q2 right, q3 wrong, q4 wrong
r1 = ans(ids[0], "definitely wrong"); print("ANS wrong", r1.status_code, r1.json())
q2 = c.get  # noqa
db = Session(); correct2 = db.get(FakeQ, ids[1]).correct_answer; db.close()
r2 = ans(ids[1], correct2); print("ANS right", r2.status_code, r2.json()["is_correct"])
ans(ids[2], "nope"); ans(ids[3], "nope")

print("ANS missing q ->", ans(9999, "x").status_code, "(expect 404)")

r = c.get(f"{P}/retry/1", params={"category": "Quantitative"})
print("RETRY", r.status_code, [q["id"] for q in r.json()], "(expect 3 ids, newest first)")
assert len(r.json()) == 3

r = c.get(f"{P}/analysis/1"); print("ANALYSIS", r.status_code)
a = r.json(); print("  weak:", a["weak_categories"], "| recs:", len(a["recommendations"]))

r = c.post(f"{P}/weak", json={"session_id": 1, "count_per_category": 2})
print("WEAK", r.status_code, "weak:", r.json()["weak_categories"], "| questions:", len(r.json()["questions"]))

# retry mode: answer a missed question correctly, it should leave the retry list
db = Session(); fix = db.get(FakeQ, ids[0]).correct_answer; db.close()
ans(ids[0], fix, mode="retry")
r = c.get(f"{P}/retry/1", params={"category": "Quantitative"})
print("RETRY after fixing one:", [q["id"] for q in r.json()], "(expect 2 ids)")
assert len(r.json()) == 2
print("\nALL CHECKS PASSED")
