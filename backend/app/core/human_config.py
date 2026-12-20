"""Module 4 (Human Interview) centralized configuration.

Owned by Person 1. Feature modules must import constants from this file
instead of hardcoding magic numbers.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class HumanInterviewSettings(BaseSettings):
    SLOT_DEFAULT_MIN: int = 30
    JOIN_EARLY_MIN: int = 10
    JOIN_GRACE_MIN: int = 15
    CANCEL_CUTOFF_HOURS: int = 2
    FEEDBACK_REMINDER_HOURS: int = 48
    AUTOSAVE_SECONDS: int = 12
    JITSI_DOMAIN: str = "meet.jit.si"

    model_config = SettingsConfigDict(
        case_sensitive=True,
        env_file=".env",
        extra="ignore",
    )


human_settings = HumanInterviewSettings()

SLOT_DEFAULT_MIN = human_settings.SLOT_DEFAULT_MIN
JOIN_EARLY_MIN = human_settings.JOIN_EARLY_MIN
JOIN_GRACE_MIN = human_settings.JOIN_GRACE_MIN
CANCEL_CUTOFF_HOURS = human_settings.CANCEL_CUTOFF_HOURS
FEEDBACK_REMINDER_HOURS = human_settings.FEEDBACK_REMINDER_HOURS
AUTOSAVE_SECONDS = human_settings.AUTOSAVE_SECONDS
JITSI_DOMAIN = human_settings.JITSI_DOMAIN
