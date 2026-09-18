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

    class Config:
        case_sensitive = True

settings = Settings()
