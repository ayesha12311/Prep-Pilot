import os
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    PROJECT_NAME: str = "Prep-Pilot Platform"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "PREP_PILOT_SECRET_KEY_CHANGE_IN_PRODUCTION_12345"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # SQLite default for local development, easily swappable to PostgreSQL
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./prep_pilot.db")

    # Frontend address - used in reset-password links and Google login redirects
    FRONTEND_URL: str = "http://localhost:3000"

    # Password reset
    RESET_TOKEN_EXPIRE_MINUTES: int = 30
    RESET_REQUEST_COOLDOWN_SECONDS: int = 60
    PASSWORD_MIN_LENGTH: int = 8

    # Email (SMTP) - leave SMTP_HOST empty to print reset links in the terminal
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True
    EMAIL_FROM: str = "Prep-Pilot <no-reply@prep-pilot.local>"

    # Google OAuth (real values come from .env)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/google/callback"

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "ignore"


settings = Settings()