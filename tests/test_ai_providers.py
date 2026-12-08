from dataclasses import replace
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
import json
import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app import ai_providers
from app.ai_providers import ProviderManager
from app.main import app


def complete(manager, keys, handler):
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        return manager.complete(client, keys, lambda _: {"messages": []}, False)


def answer():
    return httpx.Response(200, json={"choices": [{"message": {"content": "result"}}]})


@pytest.mark.parametrize(("http_status", "code", "reason"), [
    (401, "invalid_api_key", "invalid_api_key"),
    (401, "api_key_expired", "expired_api_key"),
    (403, None, "forbidden"),
    (402, None, "insufficient_credits"),
    (429, "project_spend_limit_exceeded", "insufficient_credits"),
])
def test_permanent_failures_are_classified_and_never_retried(http_status, code, reason):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(http_status, json={"error": {"code": code}})

    manager = ProviderManager(retries=3)
    _, _, failure = complete(manager, {"openai": "fake"}, handler)
    assert failure.reason == reason
    assert len(calls) == 1
    assert manager.snapshot({"openai": "fake"})["openai"]["status"] == reason


@pytest.mark.parametrize("paid", [False, True])
def test_fallback_preserves_free_tier_and_requires_paid_opt_in(paid):
    calls = []
    keys = {"bazaarlink": "bazaar", "openrouter": "router", "openai": "paid"}

    def handler(request):
        calls.append(request.headers["Authorization"])
        if request.url.host == "api.bazaarlink.ai":
            assert request.headers["X-Free-Fallback"] == "false"
            return httpx.Response(401)
        if request.url.host == "openrouter.ai":
            assert json.loads(request.content)["model"].endswith(":free")
            raise httpx.ReadTimeout("upstream details")
        return answer()

    result, provider, failure = complete(ProviderManager(retries=2, allow_paid_fallback=paid), keys, handler)
    assert calls == ["Bearer bazaar", "Bearer router"] + (["Bearer paid"] if paid else [])
    assert (result, provider) == (("result", "openai") if paid else (None, "openrouter"))
    if not paid:
        assert failure.reason == "timeout"


def test_retries_observe_retry_after_and_consume_rate_budget(monkeypatch):
    sleeps = []
    monkeypatch.setattr(ai_providers, "sleep", sleeps.append)
    monkeypatch.setattr(ai_providers, "monotonic", lambda: 10)
    calls = []

    def handler(request):
        calls.append(request)
        if len(calls) == 1:
            return httpx.Response(429, headers={"Retry-After": "2"})
        if len(calls) == 2:
            raise httpx.ConnectTimeout("connection not established")
        return answer()

    manager = ProviderManager(retries=3, requests_per_minute=3)
    assert complete(manager, {"openai": "fake"}, handler) == ("result", "openai", None)
    assert sleeps == [2.0, 1.0]
    assert complete(manager, {"openai": "fake"}, handler)[2].reason == "local_rate_limited"
    assert len(calls) == 3
    monkeypatch.setattr(ai_providers, "monotonic", lambda: 70)
    assert complete(manager, {"openai": "fake"}, handler)[0] == "result"


def test_long_retry_after_skips_retry_and_falls_back(monkeypatch):
    monkeypatch.setattr(ai_providers, "sleep", lambda delay: pytest.fail("Retry must not block this request"))
    date = format_datetime(datetime.now(timezone.utc) + timedelta(minutes=5), usegmt=True)
    assert ai_providers.retry_after(date) > 250

    def handler(request):
        if request.url.host == "api.bazaarlink.ai":
            return httpx.Response(503, headers={"Retry-After": date})
        return answer()

    assert complete(ProviderManager(retries=2), {"bazaarlink": "fake", "openrouter": "fake"}, handler) == (
        "result", "openrouter", None,
    )


def test_diagnostics_are_protected_and_provider_logs_are_redacted(monkeypatch, caplog):
    key, returned_secret, diagnostic_secret = "fake-api-key", "fake-upstream-secret", "fake-admin-token"
    manager = ProviderManager()
    monkeypatch.setattr(app.state, "ai_providers", manager)
    monkeypatch.setattr(app.state, "settings", replace(app.state.settings, ai_api_key=key,
                        ai_status_token=diagnostic_secret))
    caplog.set_level(logging.DEBUG, logger="uvicorn.error")
    complete(manager, {"openai": key}, lambda request: httpx.Response(
        401, json={"error": {"message": returned_secret}},
    ))
    with TestClient(app) as client:
        assert client.get("/api/ai/status").status_code == 401
        assert client.get("/api/ai/status", headers={"Authorization": "Bearer wrong"}).status_code == 401
        response = client.get("/api/ai/status", headers={"Authorization": f"Bearer {diagnostic_secret}"})
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    assert response.headers["x-request-id"]
    assert response.json()["providers"]["openai"]["status"] == "invalid_api_key"
    assert all(secret not in caplog.text + response.text for secret in (key, returned_secret, diagnostic_secret))
