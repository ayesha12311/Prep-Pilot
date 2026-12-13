from sqlalchemy.orm import Session
from app.core.database import engine
from app.models.aptitude_question import AptitudeQuestion as Q
from app.schemas.aptitude_questions import section_key_for
from app.services.llm_question_service import _resolve_category

with Session(engine) as db:
    print("SECTION MAP:")
    for c in sorted({q.category for q in db.query(Q).all()}):
        print(" ", repr(c), "->", section_key_for(c))
    print("RESOLVE:")
    for c in ["quant", "Quantitative", "QUANTITATIVE", "logical", "verbal", "technical", "SQL", "React", "Operating Systems"]:
        rows, save_as = _resolve_category(db, Q, c)
        print(" ", repr(c), "->", len(rows), "rows, save_as", repr(save_as))
