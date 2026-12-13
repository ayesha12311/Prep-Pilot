from app.db.session import SessionLocal
from app.models.aptitude_question import AptitudeQuestion
db = SessionLocal()
rows = db.query(AptitudeQuestion.category).all()
from collections import Counter
print("total questions:", len(rows))
print(Counter(r[0] for r in rows))
