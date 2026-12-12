from unittest.mock import Mock, call

import httpx
import pytest

from app.services import llm_service as llm


@pytest.fixture
def provider(monkeypatch):
    monkeypatch.setattr(llm.settings, "LLM_PROVIDER", "groq")
    monkeypatch.setattr(llm.settings, "LLM_API_KEY", "fake")
    monkeypatch.setattr(llm.settings, "LLM_MODEL", "primary")
    monkeypatch.setattr(llm.settings, "LLM_AUTO_MODELS", False)
    monkeypatch.setattr(llm.settings, "LLM_FALLBACK_MODELS", "second,third")
    monkeypatch.setattr(llm.settings, "LLM_MAX_MODELS_PER_CALL", 3)
    monkeypatch.setattr(llm, "_cooldown", {})
    adapter = Mock(return_value='{"answer":"FIFO"}')
    monkeypatch.setattr(llm, "_call_openai_compatible", adapter)
    return adapter


@pytest.mark.parametrize("options", [{}, {"timeout": 8}])
@pytest.mark.parametrize("raw", ["null", "42", '"text"', "true"])
def test_reject_scalar_reply(provider, options, raw):
    provider.return_value = raw
    with pytest.raises(llm.LLMError, match="object or array"):
        llm.generate_json("What order does a queue use?", parse_retries=0, **options)


@pytest.mark.parametrize("options", [{}, {"timeout": 8}])
def test_config_and_zero_override(monkeypatch, provider, options):
    monkeypatch.setattr(llm.settings, "LLM_TEMPERATURE", 0.6)
    llm.generate_json("Queue order?", **options)
    assert provider.call_args.args == ("primary", "Queue order?", None, 0.6, True)
    llm.generate_json("Queue order?", temperature=0, **options)
    assert provider.call_args.args[3] == 0


def test_retry_invalid_shape(provider):
    provider.side_effect = ["null", '[{"answer":"FIFO"}]']
    assert llm.generate_json("Queue order?") == [{"answer": "FIFO"}]
    assert provider.call_count == 2


@pytest.fixture
def sleep(monkeypatch):
    sleep = Mock()
    monkeypatch.setattr(llm.time, "sleep", sleep)
    return sleep


@pytest.fixture
def limited():
    request = httpx.Request("POST", "https://example.invalid")
    return httpx.HTTPStatusError("limited", request=request, response=httpx.Response(429))


@pytest.mark.parametrize("limit, models", [(1, ["primary"] * 3), (3, ["primary", "second", "third"])])
def test_rate_limit_backoff(monkeypatch, provider, sleep, limited, limit, models):
    monkeypatch.setattr(llm.settings, "LLM_MAX_MODELS_PER_CALL", limit)
    monkeypatch.setattr(llm.settings, "LLM_MAX_RETRIES", 3)
    provider.side_effect = [limited, limited, '{"answer":"FIFO"}']
    assert llm.generate_json("Queue order?") == {"answer": "FIFO"}
    assert [c.args[0] for c in provider.call_args_list] == models
    assert sleep.call_args_list == [call(2), call(4)]


def test_all_retries_fail(monkeypatch, provider, sleep, limited):
    monkeypatch.setattr(llm.settings, "LLM_MAX_MODELS_PER_CALL", 1)
    monkeypatch.setattr(llm.settings, "LLM_MAX_RETRIES", 5)
    provider.side_effect = limited
    with pytest.raises(llm.LLMError, match="limited"):
        llm.generate_json("Queue order?")
    assert provider.call_count == 5
    assert sleep.call_args_list == [call(2), call(4), call(4)]


def test_last_model_rate_limited(provider, sleep, limited):
    provider.side_effect = limited
    with pytest.raises(llm.LLMError, match="limited"):
        llm.generate_json("Queue order?")
    assert [c.args[0] for c in provider.call_args_list] == ["primary", "second", "third"]
    assert sleep.call_args_list == [call(2), call(4)]


def test_backoff_cap_spans_parse_retries(monkeypatch, provider, sleep, limited):
    monkeypatch.setattr(llm, "get_model_chain", lambda: ["primary", "second", "third", "fourth"])
    provider.side_effect = [limited, limited, "null", limited, limited, limited, "[]"]
    assert llm.generate_json("Queue order?") == []
    assert provider.call_count == 7
    assert sleep.call_args_list == [call(2), call(4), call(2), call(2)]
