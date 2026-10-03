from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

connect_args = {"check_same_thread": False} if "sqlite" in settings.DATABASE_URL else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_sqlite_columns():
    """Ensure all model columns exist in SQLite database if created prior to model updates."""
    if "sqlite" not in settings.DATABASE_URL:
        return
    import sqlite3
    db_path = settings.DATABASE_URL.replace("sqlite:///", "").replace("sqlite://", "").split("?")[0]
    if db_path.startswith("./"):
        db_path = db_path[2:]
    try:
        conn = sqlite3.connect(db_path)
        c = conn.cursor()
        existing = [col[1] for col in c.execute("PRAGMA table_info(resume_reports)").fetchall()]
        if existing:
            needed = [
                ("score_breakdown", "JSON"),
                ("underrepresented_skills", "JSON"),
                ("resume_issues", "JSON"),
                ("projects", "JSON"),
                ("certifications", "JSON"),
                ("analysis_metadata", "JSON"),
            ]
            for col, col_type in needed:
                if col not in existing:
                    c.execute(f"ALTER TABLE resume_reports ADD COLUMN {col} {col_type}")
            conn.commit()
        conn.close()
    except Exception as e:
        print(f"[Database] SQLite schema check warning: {e}")