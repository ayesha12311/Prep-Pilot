from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

from app.core.config import settings
from app.core.database import engine, Base
from app.api.router import api_router
import app.models  # noqa: F401  - make sure all tables are registered

# Initialize all database tables & ensure SQLite schema is up to date
Base.metadata.create_all(bind=engine)
from app.core.database import ensure_sqlite_columns, SessionLocal
ensure_sqlite_columns()

# Ensure default questions are present if database is fresh/empty
try:
    from app.models.aptitude_question import AptitudeQuestion
    from app.seed_questions import seed_questions
    with SessionLocal() as _db:
        if _db.query(AptitudeQuestion).count() == 0:
            seed_questions(_db)
except Exception as _e:
    print(f"[Main] Aptitude questions auto-seed check: {_e}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json"
)

# CORS setup for frontend connection
allowed_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Needed for Google login: stores a short-lived security "state" cookie
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.SECRET_KEY,
    same_site="lax",
    https_only=False,  # change to True when the site runs on HTTPS
)

# Register API v1 routes
app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/")
def root():
    return {
        "title": "Prep-Pilot API",
        "description": "Modular, JD-Driven Placement Preparation Platform",
        "version": "1.0.0",
        "docs_url": "/docs"
    }


@app.get(f"{settings.API_V1_STR}/health")
def health_check():
    return {"status": "healthy", "platform": "Prep-Pilot", "version": "1.0.0"}