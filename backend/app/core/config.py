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

        # --- LLM layer (aptitude question generation, explanations, etc.) ---
    # LLM_PROVIDER: gemini | groq | openrouter | ollama
    LLM_PROVIDER: str = "gemini"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = ""                 # optional: a preferred model that is tried FIRST. Empty = fully automatic
    LLM_AUTO_MODELS: bool = True        # discover every usable model on the key and fall through them
    LLM_FALLBACK_MODELS: str = ""       # optional extra models, comma-separated
    LLM_MAX_MODELS_PER_CALL: int = 8    # stop after trying this many models in one call
    LLM_BASE_URL: str = ""
    LLM_TIMEOUT_SECONDS: int = 60
    LLM_MAX_RETRIES: int = 2            # attempts per model ONLY when just one model is available

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "ignore"

settings = Settings()