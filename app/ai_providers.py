"""Transport policy and last-observed health for the configured AI providers."""

from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import logging
from threading import Lock
from time import monotonic, sleep

import httpx

from app.event_log import event

TIMEOUT_SECONDS = 15.0
OPENROUTER_TIMEOUT_SECONDS = 40.0
OPENROUTER_MODEL = "inclusionai/ling-3.2-flash:free"
BAZAARLINK_MODEL = "deepseek/deepseek-v4-flash-0731free"


@dataclass(frozen=True)
class Provider:
    name: str
    url: str
    model: str
    timeout: float
    paid: bool = False


PROVIDERS = (
    Provider("bazaarlink", "https://api.bazaarlink.ai/v1/chat/completions",
             BAZAARLINK_MODEL, OPENROUTER_TIMEOUT_SECONDS),
    Provider("openrouter", "https://openrouter.ai/api/v1/chat/completions",
             OPENROUTER_MODEL, OPENROUTER_TIMEOUT_SECONDS),
    Provider("openai", "https://api.openai.com/v1/chat/completions", "gpt-4o-mini", TIMEOUT_SECONDS, paid=True),
)
CREDIT_ERRORS = (
    "insufficient_quota", "insufficient_credits", "billing_hard_limit_reached",
    "api_key_spend_limit_exceeded", "project_spend_limit_exceeded",
    "organization_spend_limit_exceeded", "organization_usage_limit_exceeded",
)
RETRYABLE = {"rate_limited", "connect_error", "connect_timeout", "service_unavailable"}
FALLBACK = RETRYABLE | {"invalid_api_key", "expired_api_key", "forbidden", "insufficient_credits",
                        "timeout", "invalid_response", "transport_error"}


@dataclass(frozen=True)
class ProviderFailure:
    reason: str
    status: int | None = None
    retry_after: float = 0


def retry_after(value: str | None) -> float:
    if value is None:
        return 0
    try:
        if value.isascii() and value.isdecimal():
            return float(int(value))
        target = parsedate_to_datetime(value)
        return max(0, (target - datetime.now(timezone.utc)).total_seconds())
    except (TypeError, ValueError, OverflowError):
        return 0


def response_failure(status: int, code, wait: float) -> ProviderFailure:
    reason = {
        401: "expired_api_key" if code in ("expired_api_key", "api_key_expired", "token_expired") else "invalid_api_key",
        402: "insufficient_credits",
        403: "forbidden",
        408: "timeout",
        429: "insufficient_credits" if code in CREDIT_ERRORS
        else "rate_limited",
    }.get(status, "service_unavailable" if status in {500, 502, 503, 504} else "request_rejected")
    return ProviderFailure(reason, status, wait)


def send(client, provider, key, body, deep):
    headers = {"Authorization": f"Bearer {key}"}
    if provider.name == "bazaarlink":
        headers["X-Free-Fallback"] = "false"
    try:
        response = client.post(provider.url, headers=headers, json={**body, "model": provider.model},
                               timeout=75.0 if deep else provider.timeout)
    except httpx.ConnectTimeout:
        return None, ProviderFailure("connect_timeout")
    except httpx.TimeoutException:
        return None, ProviderFailure("timeout")
    except httpx.ConnectError:
        return None, ProviderFailure("connect_error")
    except httpx.HTTPError:
        return None, ProviderFailure("transport_error")
    try:
        data = response.json()
    except ValueError:
        data = {}
    error = data.get("error") if isinstance(data, dict) else None
    wait = retry_after(response.headers.get("Retry-After"))
    if not response.is_success:
        return None, response_failure(response.status_code, error.get("code") if isinstance(error, dict) else None, wait)
    if isinstance(error, dict) and type(error.get("code")) is int and 400 <= error["code"] <= 599:
        return None, response_failure(error["code"], None, wait)
    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        content = None
    if not isinstance(content, str):
        return None, ProviderFailure("invalid_response", response.status_code)
    return content, None


@dataclass
class ProviderManager:
    retries: int = 0
    requests_per_minute: int = 30
    allow_paid_fallback: bool = False
    _attempts: deque = field(default_factory=deque, init=False)
    _health: dict = field(default_factory=dict, init=False)
    _lock: Lock = field(default_factory=Lock, init=False)

    def admit(self) -> bool:
        with self._lock:
            now = monotonic()
            while self._attempts and self._attempts[0] <= now - 60:
                self._attempts.popleft()
            if len(self._attempts) >= self.requests_per_minute:
                return False
            self._attempts.append(now)
            return True

    def snapshot(self, keys) -> dict:
        with self._lock:
            return {provider.name: {
                "configured": bool(keys.get(provider.name)),
                **(self._health.get(provider.name, {"status": "unknown"}) if keys.get(provider.name)
                   else {"status": "not_configured"}),
            } for provider in PROVIDERS}

    def complete(self, client, keys, body_for, deep):
        candidates = [provider for provider in PROVIDERS if keys.get(provider.name)]
        previous = None
        failure = None
        for provider in candidates:
            if previous is not None:
                if provider.paid and not self.allow_paid_fallback:
                    continue
                event("ai.fallback", logging.WARNING, provider=previous, next_provider=provider.name,
                      reason=failure.reason)
            previous = provider.name
            for attempt in range(self.retries + 1):
                if not self.admit():
                    event("ai.rate_limited", logging.WARNING, provider=provider.name)
                    return None, provider.name, ProviderFailure("local_rate_limited")
                started = monotonic()
                event("ai.request.started", provider=provider.name, attempt=attempt + 1)
                content, failure = send(client, provider, keys[provider.name], body_for(provider.name), deep)
                elapsed = round((monotonic() - started) * 1000)
                status = failure.reason if failure else "ok"
                with self._lock:
                    self._health[provider.name] = {"status": status, "latency_ms": elapsed,
                                                   "checked_at": datetime.now(timezone.utc).isoformat()}
                event("ai.request.finished", logging.WARNING if failure else logging.INFO,
                      provider=provider.name, attempt=attempt + 1, duration_ms=elapsed,
                      status=status, http_status=failure.status if failure else 200)
                if failure is None:
                    return content, provider.name, None
                if attempt == self.retries or failure.reason not in RETRYABLE or failure.retry_after > 10:
                    break
                delay = max(0.5 * 2 ** attempt, failure.retry_after)
                event("ai.retry", logging.DEBUG, provider=provider.name, reason=status, delay_seconds=delay)
                sleep(delay)
            if failure.reason not in FALLBACK:
                break
        return None, previous, failure


def provider_keys(settings):
    return {"openai": settings.ai_api_key, "openrouter": settings.openrouter_api_key,
            "bazaarlink": settings.bazaarlink_api_key}
