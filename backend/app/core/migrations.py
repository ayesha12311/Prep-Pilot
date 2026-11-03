"""
Safe migration and schema sync utility for Prep-Pilot.
Ensures both fresh and existing SQLite / PostgreSQL databases have all required
Module 3 tables and columns without dropping tables or losing existing data.
"""
from sqlalchemy import inspect, text
from app.core.database import engine, Base
import logging

logger = logging.getLogger("prep_pilot.migrations")


def apply_module3_migrations():
    """
    1. Runs create_all to create any missing tables (interview_sessions, interview_questions, interview_answers).
    2. Inspects interview_reports table and adds missing columns if upgrading an existing database.
    """
    # Create missing tables
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    if "interview_reports" in inspector.get_table_names():
        columns = {col["name"] for col in inspector.get_columns("interview_reports")}
        
        column_definitions = {
            "interview_id": "INTEGER",
            "overall_score": "FLOAT",
            "strengths": "JSON",
            "weaknesses": "JSON",
            "advice": "TEXT",
            "speech_score": "FLOAT",
            "visual_score": "FLOAT",
            "per_question": "JSON",
            "status": "VARCHAR DEFAULT 'finished'",
            "created_at": "DATETIME"
        }

        with engine.begin() as conn:
            for col_name, col_type in column_definitions.items():
                if col_name not in columns:
                    logger.info(f"Adding missing column '{col_name}' to interview_reports table.")
                    try:
                        conn.execute(text(f"ALTER TABLE interview_reports ADD COLUMN {col_name} {col_type}"))
                    except Exception as e:
                        logger.warning(f"Could not add column {col_name}: {e}")
