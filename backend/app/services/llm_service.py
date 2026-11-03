"""
Shared LLM Service Interface.
Person 1 owns the real LLM implementation (Claude / OpenAI / Gemini with retry/backoff and Pydantic validation).
This foundation stub provides generate_json() to ensure zero hardcoded provider calls across all agents.
"""
from typing import Type, TypeVar, Optional, Dict, Any
from pydantic import BaseModel
import os
import json
import logging

logger = logging.getLogger("prep_pilot.llm_service")

T = TypeVar("T", bound=BaseModel)


class LLMService:
    @staticmethod
    def generate_json(
        prompt: str,
        response_model: Type[T],
        system_prompt: Optional[str] = None,
        temperature: float = 0.2
    ) -> T:
        """
        Generates structured, Pydantic-validated JSON from an LLM.
        Person 1 wires this to actual Claude/OpenAI/Gemini provider with retry/backoff.
        """
        # Foundation stub returns empty/valid instance or mock for tests
        logger.info(f"LLMService.generate_json invoked for model: {response_model.__name__}")
        try:
            # If default instantiation succeeds, return it
            return response_model()
        except Exception:
            # Fallback stub instantiation
            return response_model.model_validate({})


llm_service = LLMService()
