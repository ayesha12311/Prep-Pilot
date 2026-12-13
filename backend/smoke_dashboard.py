from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import database
from app.core.database import get_db
Base = database.Base
import app.models
from app.models.practice_attempt import PracticeAttempt
from app.models.aptitude_result import AptitudeResult
from app.main import app

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
Base.metadata.create_all(engine)
Session = sessionmaker(bind=engine)

db = Session()
# Session 1: practice history. Quantitative 1/4 correct (weak), Verbal 3/3 correct (strong)
for i, ok in enumerate([True, False, False, False]):
    db.add(PracticeAttempt(session_id=1, question_id=i + 1, category="Quantitative",
                           difficulty="Easy", selected_answer="x", is_correct=ok, mode="practice"))
for i in range(3):
    db.add(PracticeAttempt(session_id=1, question_id=10 + i, category="Verbal",
                           difficulty="Medium", selected_answer="x", is_correct=True, mode="practice"))
# Session 2: only a finished test (no practice attempts)
db.add(AptitudeResult(session_id=2,
                      section_scores={"quant": 35.0, "logical": 80.0, "verbal": 70.0, "technical": 55.0},
                      strengths=["Logical"], weaknesses=["Quant"], total_score=60.0))
db.commit(); db.close()


def override():
    s = Session()
    try:
        yield s
    finally:
        s.close()

app.dependency_overrides[get_db] = override
c = TestClient(app)

r = c.get("/api/v1/dashboard/1"); d = r.json()
print("S1", r.status_code, "| practice:", d["aptitude_practice"]["source"],
      "| attempts:", d["aptitude_practice"]["total_attempts"],
      "| accuracy:", d["aptitude_practice"]["accuracy"])
print("   weak:", d["aptitude_practice"]["weak_categories"],
      "| strong:", d["aptitude_practice"]["strong_categories"],
      "| recs:", len(d["aptitude_practice"]["recommendations"]))
assert r.status_code == 200 and d["aptitude_practice"]["source"] == "practice"
assert d["aptitude_practice"]["total_attempts"] == 7

r = c.get("/api/v1/dashboard/2"); d = r.json()
print("S2", r.status_code, "| source:", d["aptitude_practice"]["source"],
      "| weak:", d["aptitude_practice"]["weak_categories"],
      "| aptitude_report total:", d["aptitude_report"]["total_score"])
assert d["aptitude_practice"]["source"] == "test"

r = c.get("/api/v1/dashboard/3"); d = r.json()
print("S3", r.status_code, "| aptitude_practice:", d["aptitude_practice"], "(expect None)")
assert d["aptitude_practice"] is None
print("\nDASHBOARD CHECKS PASSED")
