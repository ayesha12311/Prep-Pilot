"""
Provider-agnostic LLM wrapper for Prep-Pilot.

Usage elsewhere in the codebase:
    from app.services.llm_service import generate_json, generate_text, LLMError

Model selection (LLM_AUTO_MODELS=true, the default):
    1. LLM_MODEL (if set) is tried first
    2. then LLM_FALLBACK_MODELS (if set)
    3. then every text model the provider says this API key can use (discovered, cached 1h)
    4. then built-in defaults as a last resort
Models that fail are put on a short cooldown so later calls skip them.
"""
import json
import logging
import re
import time
from contextvars import ContextVar
from typing import Any, Optional

import httpx
from pydantic import JsonValue, TypeAdapter, ValidationError

from app.core.config import settings

logger = logging.getLogger(__name__)
_JSON_REPLY = TypeAdapter(dict[str, JsonValue] | list[JsonValue])
_MAX_JSON_BACKOFF_SECONDS = 10
_backoff_left = ContextVar[int | None]("json_backoff_left", default=None)


def _backoff(seconds: int) -> None:
    remaining = _backoff_left.get()
    if remaining is not None:
        seconds = min(seconds, remaining)
        _backoff_left.set(remaining - seconds)
    if seconds:
        time.sleep(seconds)


class LLMError(Exception):
    """Raised when the LLM call fails or returns unusable output."""


_PROVIDER_DEFAULTS = {
    "gemini": {
        "model": "gemini-flash-latest",
        "fallbacks": ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.6-flash"],
        "base_url": "https://generativelanguage.googleapis.com/v1beta",
    },
    "groq": {
        "model": "llama-3.3-70b-versatile",
        "fallbacks": ["llama-3.1-8b-instant"],
        "base_url": "https://api.groq.com/openai/v1",
    },
    "openrouter": {
        "model": "meta-llama/llama-3.3-70b-instruct:free",
        "fallbacks": [],
        "base_url": "https://openrouter.ai/api/v1",
    },
    "ollama": {
        "model": "llama3.1",
        "fallbacks": [],
        "base_url": "http://localhost:11434/v1",
    },
}

# Model names containing any of these are not chat/text models -> never used
_EXCLUDE_WORDS = (
    "embed", "tts", "image", "imagen", "veo", "live", "audio", "robotics", "computer-use",
    "aqa", "vision", "whisper", "guard", "deep-research", "transcribe", "moderation",
)

_DISCOVERY_TTL = 3600  # seconds
_discovered: dict[str, Any] = {"provider": "", "at": 0.0, "models": []}
_cooldown: dict[str, float] = {}  # model -> unix time until which it is skipped


def _provider() -> str:
    p = (settings.LLM_PROVIDER or "gemini").strip().lower()
    if p not in _PROVIDER_DEFAULTS:
        raise LLMError(f"Unsupported LLM_PROVIDER '{p}'. Use one of: {', '.join(_PROVIDER_DEFAULTS)}")
    return p


def _base_url() -> str:
    return (settings.LLM_BASE_URL.strip() or _PROVIDER_DEFAULTS[_provider()]["base_url"]).rstrip("/")


def is_configured() -> bool:
    """True if the LLM can be called (Ollama needs no key)."""
    try:
        p = _provider()
    except LLMError:
        return False
    return p == "ollama" or bool(settings.LLM_API_KEY.strip())


# ---------------------------------------------------------------------------
# Model discovery + ordering
# ---------------------------------------------------------------------------
def _rank(name: str) -> tuple:
    """Lower = tried earlier. Prefer flash/standard models; pro, lite and previews later."""
    n = name.lower()
    score = 0
    if "pro" in n:
        score += 40
    if any(w in n for w in ("lite", "mini", "instant", "8b")):
        score += 10
    if "flash" not in n and "pro" not in n and _provider() == "gemini":
        score += 30
    if "preview" in n or "exp" in n:
        score += 5
    if "latest" in n:
        score -= 3
    return (score, name)


def _discover_models() -> list[str]:
    """Ask the provider which models this key can use. Cached for an hour."""
    provider = _provider()
    now = time.time()
    if _discovered["provider"] == provider and now - _discovered["at"] < _DISCOVERY_TTL:
        return _discovered["models"]

    found: list[str] = []
    try:
        if provider == "gemini":
            resp = httpx.get(
                f"{_base_url()}/models",
                params={"pageSize": 200},
                headers={"x-goog-api-key": settings.LLM_API_KEY},
                timeout=15,
            )
            resp.raise_for_status()
            for m in resp.json().get("models", []):
                name = str(m.get("name", "")).removeprefix("models/")
                if "generateContent" not in m.get("supportedGenerationMethods", []):
                    continue
                if not name.startswith("gemini"):
                    continue
                if any(w in name.lower() for w in _EXCLUDE_WORDS):
                    continue
                found.append(name)
        else:  # groq / openrouter / ollama (OpenAI-style /models)
            headers = {}
            if settings.LLM_API_KEY.strip():
                headers["Authorization"] = f"Bearer {settings.LLM_API_KEY}"
            resp = httpx.get(f"{_base_url()}/models", headers=headers, timeout=15)
            resp.raise_for_status()
            for m in resp.json().get("data", []):
                name = str(m.get("id", ""))
                if not name or any(w in name.lower() for w in _EXCLUDE_WORDS):
                    continue
                if provider == "openrouter" and ":free" not in name:
                    continue
                found.append(name)
        found = sorted(set(found), key=_rank)
        logger.info("Discovered %s usable %s models", len(found), provider)
        _discovered.update(provider=provider, at=now, models=found)
    except Exception as e:  # discovery is best-effort; defaults still work
        logger.warning("Model discovery failed (%s). Using built-in defaults.", e)
        # retry discovery in ~1 minute instead of waiting an hour
        _discovered.update(provider=provider, at=now - _DISCOVERY_TTL + 60, models=[])
        found = []
    return found


def _model_chain() -> list[str]:
    """Full ordered list of candidate models (before cooldown filtering)."""
    d = _PROVIDER_DEFAULTS[_provider()]
    pinned = settings.LLM_MODEL.strip()
    env_fallbacks = [m.strip() for m in settings.LLM_FALLBACK_MODELS.split(",") if m.strip()]

    candidates: list[str] = []
    if pinned:
        candidates.append(pinned)
    elif not settings.LLM_AUTO_MODELS:
        candidates.append(d["model"])
    candidates += env_fallbacks
    if settings.LLM_AUTO_MODELS:
        candidates += _discover_models()
    candidates += [d["model"], *d["fallbacks"]]  # last resort

    chain: list[str] = []
    for m in candidates:
        if m not in chain:
            chain.append(m)
    return chain


def get_model_chain() -> list[str]:
    """Models the next call will try, in order (cooled-down models skipped, capped)."""
    chain = _model_chain()
    now = time.time()
    live = [m for m in chain if _cooldown.get(m, 0) <= now]
    if not live:          # everything is cooling down: try them all anyway
        live = chain
    return live[: max(1, settings.LLM_MAX_MODELS_PER_CALL)]


def _cool(model: str, seconds: int) -> None:
    _cooldown[model] = time.time() + seconds


# ---------------------------------------------------------------------------
# Provider adapters: each returns the raw text of the model's reply
# ---------------------------------------------------------------------------
def _call_gemini(model: str, prompt: str, system: Optional[str], temperature: float, json_mode: bool,
                       *, base_url: str, api_key: str, timeout: float) -> str:
    url = f"{base_url}/models/{model}:generateContent"
    gen_config: dict[str, Any] = {"temperature": temperature}
    if json_mode:
        gen_config["responseMimeType"] = "application/json"
    payload: dict[str, Any] = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": gen_config,
    }
    if system:
        payload["systemInstruction"] = {"parts": [{"text": system}]}
    headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}

    resp = httpx.post(url, json=payload, headers=headers, timeout=timeout)
    resp.raise_for_status()
    data = resp.json()
    try:
        parts = data["candidates"][0]["content"]["parts"]
        return "".join(p.get("text", "") for p in parts)
    except (KeyError, IndexError, TypeError):
        raise LLMError(f"Unexpected Gemini response shape: {str(data)[:300]}")


def _call_openai_compatible(model: str, prompt: str, system: Optional[str], temperature: float, json_mode: bool,
                       *, base_url: str, api_key: str, timeout: float) -> str:
    """Groq, OpenRouter and Ollama all speak the OpenAI chat-completions format."""
    url = f"{base_url}/chat/completions"
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    payload: dict[str, Any] = {"model": model, "messages": messages, "temperature": temperature}
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    headers = {"Content-Type": "application/json"}
    if api_key.strip():
        headers["Authorization"] = f"Bearer {api_key}"

    resp = httpx.post(url, json=payload, headers=headers, timeout=timeout)
    resp.raise_for_status()
    data = resp.json()
    try:
        return data["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, TypeError):
        raise LLMError(f"Unexpected response shape: {str(data)[:300]}")


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def generate_text(
    prompt: str,
    system: Optional[str] = None,
    temperature: float = 0.4,
    json_mode: bool = False,
) -> str:
    """
    Call the LLM, moving through the model chain until one answers.

      429 / 5xx / timeout -> short cooldown, next model (retry in place only if it's the sole model)
      403 / 404           -> model not usable on this key: 10-minute cooldown, next model
      400                 -> this model rejected the request: next model (no cooldown)
      401 / other 4xx     -> fail immediately (bad key / bad request, other models won't help)
    """
    if not is_configured():
        raise LLMError("LLM is not configured. Set LLM_PROVIDER and LLM_API_KEY in backend/.env")

    provider = _provider()
    call = _call_gemini if provider == "gemini" else _call_openai_compatible
    chain = get_model_chain()
    attempts = settings.LLM_MAX_RETRIES if len(chain) == 1 else 1
    last_err: Optional[Exception] = None

    for index, model in enumerate(chain):
        for attempt in range(1, attempts + 1):
            try:
                text = call(
                    model, prompt, system, temperature, json_mode,
                    base_url=_base_url(), api_key=settings.LLM_API_KEY,
                    timeout=settings.LLM_TIMEOUT_SECONDS,
                )
                _cooldown.pop(model, None)
                if model != chain[0]:
                    logger.info("LLM answered using model '%s'", model)
                return text
            except httpx.HTTPStatusError as e:
                status = e.response.status_code
                last_err = e
                if status == 429 or status >= 500:
                    _cool(model, 60 if status == 429 else 45)
                    if attempt < attempts:
                        _backoff(2 * attempt)
                        continue
                    if json_mode and status == 429 and index + 1 < len(chain):
                        _backoff(min(2 * (index + 1), 8))
                    logger.warning("%s returned %s. Trying next model.", model, status)
                    break
                if status in (403, 404):
                    _cool(model, 600)
                    logger.warning("%s not available (%s). Trying next model.", model, status)
                    break
                if status == 400:
                    logger.warning("%s rejected the request (400): %s", model, e.response.text[:150])
                    break
                raise LLMError(f"LLM request failed ({status}) on '{model}': {e.response.text[:300]}")
            except (httpx.TimeoutException, httpx.TransportError) as e:
                last_err = e
                _cool(model, 30)
                if attempt < attempts:
                    _backoff(2 * attempt)
                    continue
                logger.warning("%s network/timeout error. Trying next model.", model)
                break

    raise LLMError(f"LLM call failed on all tried models {chain}: {last_err}")


def _extract_json(text: str) -> Any:
    """Parse JSON from a model reply, tolerating ```json fences and stray prose."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass
    for open_c, close_c in (("{", "}"), ("[", "]")):
        start, end = cleaned.find(open_c), cleaned.rfind(close_c)
        if start != -1 and end > start:
            try:
                return json.loads(cleaned[start : end + 1])
            except json.JSONDecodeError:
                continue
    raise LLMError(f"Model did not return valid JSON: {text[:200]}")


def _validated_json(text: str) -> dict | list:
    """Check the shared response shape. Callers validate task-specific fields."""
    try:
        return _JSON_REPLY.validate_python(_extract_json(text), strict=True)
    except ValidationError as exc:
        raise LLMError("Expected a JSON object or array") from exc


def generate_json(
    prompt: str,
    system: Optional[str] = None,
    temperature: float | None = None,
    parse_retries: int = 1,
    *,
    provider: str | None = None,
    model: str | None = None,
    api_key: str | None = None,
    timeout: float | None = None,
) -> Any:
    """Ask the LLM for JSON and return the parsed object (dict or list)."""
    if temperature is None:
        temperature = settings.LLM_TEMPERATURE
    # Explicit calls are single-shot and never use discovery or shared cooldowns.
    if any(value is not None for value in (provider, model, api_key, timeout)):
        target = provider if provider is not None else _provider()
        if target not in _PROVIDER_DEFAULTS:
            raise LLMError("Unsupported provider")
        defaults = _PROVIDER_DEFAULTS[target]
        if api_key is None:
            api_key = settings.LLM_API_KEY if provider is None else ""
        if target != "ollama" and not api_key.strip():
            raise LLMError(f"Missing API key for {target}")
        call = _call_gemini if target == "gemini" else _call_openai_compatible
        try:
            raw = call(
                model or (settings.LLM_MODEL.strip() if provider is None else "") or defaults["model"],
                prompt, system, temperature, True,
                base_url=defaults["base_url"] if provider is not None else _base_url(),
                api_key=api_key,
                timeout=settings.LLM_TIMEOUT_SECONDS if timeout is None else timeout,
            )
            return _validated_json(raw)
        except (httpx.HTTPError, ValueError, AttributeError, TypeError) as exc:
            raise LLMError(f"{target} request or response failed") from exc

    # All parse attempts share one budget, isolated from concurrent calls.
    token = _backoff_left.set(_MAX_JSON_BACKOFF_SECONDS)
    try:
        last_err: Optional[Exception] = None
        for _ in range(parse_retries + 1):
            raw = generate_text(prompt, system=system, temperature=temperature, json_mode=True)
            try:
                return _validated_json(raw)
            except LLMError as e:
                last_err = e
                logger.warning("JSON parse failed, retrying: %s", e)
        raise LLMError(str(last_err))
    finally:
        _backoff_left.reset(token)
