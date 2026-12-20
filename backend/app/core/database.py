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
        existing_users = [col[1] for col in c.execute("PRAGMA table_info(users)").fetchall()]
        if existing_users and "password_changed_at" not in existing_users:
            c.execute("ALTER TABLE users ADD COLUMN password_changed_at DATETIME")
            conn.commit()

        existing_resume = [col[1] for col in c.execute("PRAGMA table_info(resume_reports)").fetchall()]
        if existing_resume:
            needed_resume = [
                ("score_breakdown", "JSON"),
                ("underrepresented_skills", "JSON"),
                ("resume_issues", "JSON"),
                ("projects", "JSON"),
                ("certifications", "JSON"),
                ("analysis_metadata", "JSON"),
            ]
            for col, col_type in needed_resume:
                if col not in existing_resume:
                    c.execute(f"ALTER TABLE resume_reports ADD COLUMN {col} {col_type}")
            conn.commit()

        existing_aptitude = [col[1] for col in c.execute("PRAGMA table_info(aptitude_results)").fetchall()]
        if existing_aptitude:
            needed_aptitude = [
                ("total_questions", "INTEGER DEFAULT 0"),
                ("attempted_questions", "INTEGER DEFAULT 0"),
                ("unattempted_questions", "INTEGER DEFAULT 0"),
                ("correct_answers", "INTEGER DEFAULT 0"),
                ("incorrect_answers", "INTEGER DEFAULT 0"),
                ("accuracy", "REAL DEFAULT 0.0"),
                ("time_taken_seconds", "INTEGER DEFAULT 0"),
                ("category_scores", "JSON"),
                ("answers_summary", "JSON"),
            ]
            for col, col_type in needed_aptitude:
                if col not in existing_aptitude:
                    c.execute(f"ALTER TABLE aptitude_results ADD COLUMN {col} {col_type}")
            conn.commit()
        existing_interview = [col[1] for col in c.execute("PRAGMA table_info(interview_reports)").fetchall()]
        if existing_interview:
            needed_interview = [
                ("interview_id", "INTEGER"),
                ("overall_score", "REAL"),
                ("strengths", "JSON"),
                ("weaknesses", "JSON"),
                ("advice", "TEXT"),
                ("speech_score", "REAL"),
                ("visual_score", "REAL"),
                ("per_question", "JSON"),
                ("status", "VARCHAR DEFAULT 'completed'"),
                ("created_at", "DATETIME"),
                ("human_feedback_json", "JSON"),
            ]
            for col, col_type in needed_interview:
                if col not in existing_interview:
                    c.execute(f"ALTER TABLE interview_reports ADD COLUMN {col} {col_type}")
            conn.commit()
        conn.close()
    except Exception as e:
        print(f"[Database] SQLite schema check warning: {e}")