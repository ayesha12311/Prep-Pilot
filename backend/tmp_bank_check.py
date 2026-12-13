from sqlalchemy import func
from app.core.database import SessionLocal
from app.models.aptitude_question import AptitudeQuestion

db = SessionLocal()
try:
    rows = (
        db.query(AptitudeQuestion.category, AptitudeQuestion.difficulty, func.count())
        .group_by(AptitudeQuestion.category, AptitudeQuestion.difficulty)
        .order_by(AptitudeQuestion.category)
        .all()
    )
    print("TOTAL:", sum(r[2] for r in rows))
    for cat, diff, n in rows:
        print(f"{cat!r:30} {diff!r:10} {n}")
except Exception as e:
    print("ERR:", type(e).__name__, e)
finally:
    db.close()
