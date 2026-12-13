from sqlalchemy import inspect, text, func
from app.core.database import engine
from sqlalchemy.orm import Session

insp = inspect(engine)
print("OLD COLUMNS:", [c["name"] for c in insp.get_columns("aptitude_questions")])

with engine.begin() as conn:
    n = conn.execute(text("SELECT COUNT(*) FROM aptitude_questions")).scalar()
    print("OLD ROW COUNT:", n)
    if n != 0:
        raise SystemExit("NOT EMPTY - nothing changed")
    conn.execute(text("DROP TABLE aptitude_questions"))
    print("Dropped empty aptitude_questions table")

from app.seed_questions import seed_questions
seed_questions()

from app.models.aptitude_question import AptitudeQuestion as Q
with Session(engine) as db:
    rows = (db.query(Q.category, Q.difficulty, func.count())
              .group_by(Q.category, Q.difficulty)
              .order_by(Q.category, Q.difficulty).all())
    for c, d, k in rows:
        print(repr(c), repr(d), k)
    print("TOTAL:", sum(k for _, _, k in rows))
