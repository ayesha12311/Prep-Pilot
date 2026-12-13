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

    # Speech-to-text (Whisper)
    PREP_PILOT_WHISPER_MODEL: str = "tiny"
    PREP_PILOT_PRELOAD_WHISPER: bool = True

    # Module 3 AI Interview dialogue & budget settings
    INTERVIEW_MAX_FOLLOWUPS_PER_QUESTION: int = 2
    INTERVIEW_MAX_TOTAL_TURNS: int = 20
    INTERVIEW_TIME_BUDGET_SECONDS: int = 1800
    INTERVIEW_EVALUATOR_TIMEOUT_SECONDS: float = 15.0

        # --- LLM layer (aptitude question generation, explanations, etc.) ---
    # LLM_PROVIDER: gemini | groq | openrouter | ollama
    LLM_PROVIDER: str = "gemini"
    LLM_TEMPERATURE: float = 0.4
    LLM_API_KEY: str = ""
    LLM_MODEL: str = ""                 # optional: a preferred model that is tried FIRST. Empty = fully automatic
    LLM_AUTO_MODELS: bool = True        # discover every usable model on the key and fall through them
    LLM_FALLBACK_MODELS: str = ""       # optional extra models, comma-separated
    LLM_MAX_MODELS_PER_CALL: int = 8    # stop after trying this many models in one call
    LLM_BASE_URL: str = ""
    LLM_TIMEOUT_SECONDS: int = 60
    LLM_MAX_RETRIES: int = 2            # attempts per model ONLY when just one model is available

    # Frontend address - used in reset-password links and Google login redirects
    FRONTEND_URL: str = "http://localhost:3000"

    # Password reset
    RESET_TOKEN_EXPIRE_MINUTES: int = 30
    RESET_REQUEST_COOLDOWN_SECONDS: int = 60  # TODO: not enforced yet
    PASSWORD_MIN_LENGTH: int = 8              # TODO: schemas currently hardcode min_length=8

    # Email - reset emails are sent via SendGrid (email_service.py).
    # Leave SENDGRID_API_KEY empty to print reset links in the terminal instead.
    SENDGRID_API_KEY: str = ""
    EMAIL_FROM: str = "Prep-Pilot <no-reply@prep-pilot.local>"

    # SMTP settings (email_service defaults to SendGrid or terminal printing)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True

    # Google OAuth (real values come from .env)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/google/callback"

    # GitHub OAuth (real values come from .env)
    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    GITHUB_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/github/callback"

    # Microsoft OAuth (real values come from .env)
    # Tenant: "common" = work/school + personal accounts, "organizations", "consumers", or a tenant ID
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_TENANT_ID: str = "common"
    MICROSOFT_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/microsoft/callback"

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "ignore"

settings = Settings()
