"""Run from backend with python -m app.core.migrate_interview_scores."""
import re

from sqlalchemy import inspect

from app.core.database import engine


def migrate(database=engine):
    with database.connect() as conn:
        if conn.dialect.name == "sqlite":
            # Start a real transaction before DDL, even with sqlite3 legacy transaction mode.
            conn.exec_driver_sql("BEGIN IMMEDIATE")
        columns = inspect(conn).get_columns("interview_reports")
        if next(c for c in columns if c["name"] == "total_score")["nullable"]:
            return
        if conn.dialect.name == "postgresql":
            conn.exec_driver_sql("ALTER TABLE interview_reports ALTER COLUMN total_score DROP NOT NULL")
        elif conn.dialect.name == "sqlite":
            # Preserve the installed schema, including older databases with extra columns.
            ddl = conn.exec_driver_sql(
                "SELECT sql FROM sqlite_master WHERE name='interview_reports' AND type='table'"
            ).scalar_one()
            ddl, changes = re.subn(
                r'(\btotal_score"?\s+\w+)\s+NOT\s+NULL\b', r'\1', ddl, flags=re.I
            )
            if changes != 1 or conn.exec_driver_sql("PRAGMA foreign_keys").scalar():
                raise RuntimeError("Unsupported SQLite schema or active foreign keys. No changes made.")
            objects = conn.exec_driver_sql(
                "SELECT sql FROM sqlite_master WHERE tbl_name='interview_reports' "
                "AND type IN ('index','trigger') AND sql IS NOT NULL"
            ).scalars().all()
            conn.exec_driver_sql("CREATE TABLE interview_reports_new " + ddl[ddl.index("("):])
            conn.exec_driver_sql("INSERT INTO interview_reports_new SELECT * FROM interview_reports")
            conn.exec_driver_sql("DROP TABLE interview_reports")
            conn.exec_driver_sql("ALTER TABLE interview_reports_new RENAME TO interview_reports")
            for sql in objects:
                conn.exec_driver_sql(sql)
            if conn.exec_driver_sql("PRAGMA foreign_key_check(interview_reports)").first():
                raise RuntimeError("Foreign key check failed. Rolling back.")
        else:
            raise RuntimeError("Only SQLite and PostgreSQL are supported.")
        conn.commit()


if __name__ == "__main__":
    migrate()
    print("interview_reports.total_score accepts NULL.")
