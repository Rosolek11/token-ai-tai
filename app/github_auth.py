"""GitHub OAuth with PKCE and persistent, encrypted user sessions."""

import base64
from collections import OrderedDict
from dataclasses import dataclass, field, replace
from hashlib import sha256
from html import escape
from hmac import compare_digest
import json
import logging
from pathlib import Path
import re
from secrets import token_urlsafe
from tempfile import NamedTemporaryFile
from threading import Lock
from time import monotonic, time
from urllib.parse import urlencode, urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, RedirectResponse

from app import config
from app.event_log import event
from app.github_storage import GitHubDatabase, GitHubSession, GitHubTokens, fingerprint

router = APIRouter(prefix="/api/auth/github")
SESSION_COOKIE = "tai_github_session"
OAUTH_COOKIE = "tai_github_state"
SETUP_COOKIE = "tai_github_setup"
OAUTH_AGE = 600
SESSION_AGE = 8 * 60 * 60
REFRESHABLE_SESSION_AGE = 30 * 24 * 60 * 60
PRIVATE_HEADERS = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}


@dataclass
class OAuthAttempt:
    verifier: str = field(repr=False)
    destination: str
    expires_at: float


@dataclass
class SetupAttempt:
    address: str
    expires_at: float
    subject: str = "token"


class GitHubSessions:
    def __init__(self, engine):
        self.database = GitHubDatabase(engine)
        self.attempts: OrderedDict[str, OAuthAttempt] = OrderedDict()
        self.setups: OrderedDict[str, SetupAttempt] = OrderedDict()
        self.setup_lock = Lock()
        self.lock = Lock()

    def access(self, records, key, *, add=None, remove=False):
        with self.lock:
            now = monotonic()
            for expired in [key for key, value in records.items() if value.expires_at <= now]:
                del records[expired]
            if add is not None:
                records[key] = add
                if len(records) > 256:
                    records.popitem(last=False)
            return records.pop(key, None) if remove else records.get(key)


def enabled(settings) -> bool:
    return settings.ai_provider == "github_copilot"


def configured(settings) -> bool:
    return enabled(settings) and bool(settings.github_oauth_client_id and settings.github_oauth_client_secret)


def setup_available(request: Request) -> bool:
    settings = request.app.state.settings
    origin = urlsplit(settings.public_origin)
    return (enabled(settings) and not configured(settings) and settings.github_local_setup
            and not (settings.github_oauth_client_id or settings.github_oauth_client_secret)
            and origin.scheme == "http" and origin.hostname in config.LOOPBACK_HOSTS
            and request.client is not None and request.client.host in config.LOOPBACK_HOSTS)


class GitHubTokenRejected(ValueError):
    pass


def revoke_session(database, session_id, reason, *, previous=None):
    if database.delete(session_id, previous=previous):
        event("github.session.invalidated", reason=reason)


def current_session(request: Request) -> GitHubSession | None:
    session_id = request.cookies.get(SESSION_COOKIE)
    if not session_id:
        return None
    database = request.app.state.github_sessions.database
    settings = request.app.state.settings
    session, encrypted = database.load(session_id, settings)
    if session is None:
        if encrypted:
            revoke_session(database, session_id, "credentials_invalid", previous=encrypted)
        return None
    now = int(time())
    if session.expires_at <= now:
        revoke_session(database, session_id, "session_expired", previous=encrypted)
        return None
    try:
        if session.tokens.expires_at <= now + 60 and session.tokens.refresh and session.tokens.refresh_expires_at > now:
            with database.lease("refresh:" + fingerprint(session_id), 30) as acquired:
                if not acquired:
                    raise HTTPException(503, "GITHUB_SESSION_REFRESH_IN_PROGRESS", headers=PRIVATE_HEADERS)
                current, encrypted = database.load(session_id, settings)
                if current is None:
                    return None
                session = current
                if session.tokens.expires_at <= now + 60:
                    tokens = refresh_tokens(settings, session.tokens.refresh)
                    session = replace(session, tokens=tokens)
                    if not database.save(session_id, settings, session, replacing=encrypted):
                        return None
                    event("github.session.renewed")
                    # An upstream rejection must invalidate the newly stored credentials.
                    stored, encrypted = database.load(session_id, settings)
                    if stored is None:
                        return None
                    session = stored
        if session.tokens.expires_at <= now:
            revoke_session(database, session_id, "token_expired", previous=encrypted)
            return None
        user_id, login = fetch_profile(session.token)
        if user_id != session.user_id:
            raise GitHubTokenRejected()
        return replace(session, login=login)
    except GitHubTokenRejected:
        revoke_session(database, session_id, "authorization_rejected", previous=encrypted)
        return None
    except (httpx.HTTPError, ValueError, TypeError, AttributeError):
        event("github.session.validation_failed", logging.WARNING, reason="github_unavailable")
        raise HTTPException(503, "GITHUB_SESSION_UNAVAILABLE", headers=PRIVATE_HEADERS) from None


def history_owner(request: Request, response: Response) -> str | None:
    if configured(request.app.state.settings):
        response.headers.update(PRIVATE_HEADERS)
        session = current_session(request)
        return session.user_id if session else None
    return None


def require_origin(request: Request) -> None:
    if request.headers.get("origin") != request.app.state.settings.public_origin:
        raise HTTPException(403, "GITHUB_ORIGIN_REQUIRED", headers=PRIVATE_HEADERS)


def redirect(destination: str) -> RedirectResponse:
    return RedirectResponse(destination, status_code=303, headers=PRIVATE_HEADERS)


def cookie(response: Response, key: str, value: str, age: int, origin: str) -> None:
    response.set_cookie(key, value, max_age=age, httponly=True, samesite="lax",
                        secure=origin.startswith("https://"))


@router.get("/session")
def session_status(request: Request, response: Response) -> dict:
    settings = request.app.state.settings
    ready = configured(settings)
    session = current_session(request) if ready else None
    response.headers.update(PRIVATE_HEADERS)
    status = {"enabled": enabled(settings), "configured": ready, "login": session.login if session else None}
    if setup_available(request):
        status["setupAvailable"] = True
    return status


@router.get("/login")
def login(request: Request, address: str = "", subject: str = "token") -> Response:
    settings = request.app.state.settings
    if not configured(settings) and not setup_available(request):
        event("github.login.failed", logging.WARNING, reason="not_configured")
        raise HTTPException(503, "GITHUB_OAUTH_NOT_CONFIGURED", headers=PRIVATE_HEADERS)
    address = address if re.fullmatch(r"[1-9A-HJ-NP-Za-km-z]{32,44}", address) else ""
    subject = "wallet" if subject == "wallet" else "token"
    params = {}
    if address:
        params["address"] = address
    if subject == "wallet":
        params["subject"] = "wallet"
    query = "?" + urlencode(params) if params else ""
    if request.url.netloc != urlsplit(settings.public_origin).netloc:
        return redirect(f"{settings.public_origin}{router.prefix}/login{query}")
    if not configured(settings):
        return begin_setup(request, address, subject=subject)

    state, verifier = token_urlsafe(32), token_urlsafe(48)
    destination = f"/{subject}/{address}" if address else "/analysis"
    registry = request.app.state.github_sessions
    registry.access(registry.attempts, state, add=OAuthAttempt(verifier, destination, monotonic() + OAUTH_AGE))
    challenge = base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")
    query = urlencode({"client_id": settings.github_oauth_client_id, "redirect_uri": callback_url(settings),
                       "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
                       "scope": "offline_access" if settings.github_app else "read:user", "prompt": "select_account"})
    response = redirect(f"https://github.com/login/oauth/authorize?{query}")
    cookie(response, OAUTH_COOKIE, state, OAUTH_AGE, settings.public_origin)
    return response


def callback_url(settings) -> str:
    return f"{settings.public_origin}{router.prefix}/callback"


def begin_setup(request: Request, address: str, *, subject: str = "token") -> HTMLResponse:
    settings = request.app.state.settings
    origin = settings.public_origin
    state = token_urlsafe(32)
    registry = request.app.state.github_sessions
    registry.access(registry.setups, state, add=SetupAttempt(address, monotonic() + OAUTH_AGE, subject=subject))
    manifest = json.dumps({
        "name": f"Token AI {state[:8]}", "url": origin,
        "description": "Sign in to Token AI and run analysis using your own GitHub Copilot subscription.",
        "redirect_url": f"{origin}{router.prefix}/setup/callback",
        "callback_urls": [callback_url(settings)], "public": True,
        # GitHub validates the URL even when webhook delivery is disabled.
        "hook_attributes": {"url": "https://example.com/github/webhook", "active": False},
        "default_permissions": {}, "default_events": [],
    })
    nonce = token_urlsafe(16)
    auto_submit = request.headers.get("sec-fetch-site") in {"same-origin", "none"}
    script = f"<script nonce='{nonce}'>document.getElementById('github').submit()</script>" if auto_submit else ""
    response = HTMLResponse(f'''<!doctype html><html lang="pl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Token AI · GitHub</title>
<form action="https://github.com/settings/apps/new?state={state}" method="post" id="github">
<input type="hidden" name="manifest" value="{escape(manifest, quote=True)}">
<button type="submit">Kontynuuj na GitHubie</button></form>
{script}</html>''', headers={
        **PRIVATE_HEADERS, "Content-Security-Policy": f"default-src 'none'; script-src 'nonce-{nonce}'; "
        "form-action https://github.com; base-uri 'none'; frame-ancestors 'none'",
    })
    cookie(response, SETUP_COOKIE, state, OAUTH_AGE, origin)
    return response


def exchange_manifest(code: str) -> tuple[str, str]:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", code):
        raise ValueError("Invalid GitHub manifest code")
    response = httpx.post(f"https://api.github.com/app-manifests/{code}/conversions", timeout=12, headers={
        "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
    }, trust_env=False)
    response.raise_for_status()
    data = response.json()
    client_id, secret = data.get("client_id"), data.get("client_secret")
    if not all(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_.-]+", value) for value in (client_id, secret)):
        raise ValueError("Invalid GitHub App credentials")
    return client_id, secret


def save_registration(settings, client_id: str, secret: str) -> None:
    path = config.GITHUB_LOCAL_CONFIG
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                prefix=path.name + ".", delete=False) as output:
            temporary = Path(output.name)
            output.write(f"TAI_PUBLIC_ORIGIN={settings.public_origin}\nGITHUB_OAUTH_CLIENT_ID={client_id}\n"
                         f"GITHUB_OAUTH_CLIENT_SECRET={secret}\n")
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


@router.get("/setup/callback")
def setup_callback(request: Request, state: str = "", code: str = "") -> Response:
    settings = request.app.state.settings
    registry = request.app.state.github_sessions
    state_cookie = request.cookies.get(SETUP_COOKIE, "")
    if (not setup_available(request) or request.url.netloc != urlsplit(settings.public_origin).netloc
            or not state_cookie or not compare_digest(state.encode(), state_cookie.encode())):
        raise HTTPException(400, "GITHUB_SETUP_STATE_INVALID", headers=PRIVATE_HEADERS)
    attempt = registry.access(registry.setups, state, remove=True)
    if attempt is None:
        raise HTTPException(400, "GITHUB_SETUP_STATE_INVALID", headers=PRIVATE_HEADERS)

    subj = "wallet" if attempt.subject == "wallet" else "token"
    destination = f"/{subj}/{attempt.address}?github=setup_failed#ai" if attempt.address else "/analysis?github=setup_failed"
    with registry.setup_lock:
        if setup_available(request) and code:
            try:
                client_id, secret = exchange_manifest(code)
                save_registration(settings, client_id, secret)
                request.app.state.settings = replace(settings, github_oauth_client_id=client_id,
                                                     github_oauth_client_secret=secret, github_app=True)
            except (httpx.HTTPError, OSError, ValueError, AttributeError, TypeError):
                pass
        if configured(request.app.state.settings):
            destination = f"{router.prefix}/login"
            params = {}
            if attempt.address:
                params["address"] = attempt.address
            if subj == "wallet":
                params["subject"] = "wallet"
            if params:
                destination += "?" + urlencode(params)
    response = redirect(destination)
    response.delete_cookie(SETUP_COOKIE, httponly=True)
    return response


def fetch_profile(token: str) -> tuple[str, str]:
    profile = httpx.get("https://api.github.com/user", headers={
        "Accept": "application/vnd.github+json", "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": "2022-11-28",
    }, timeout=8, follow_redirects=False, trust_env=False)
    if profile.status_code == 401:
        raise GitHubTokenRejected()
    profile.raise_for_status()
    data = profile.json()
    user_id, login = data.get("id"), data.get("login")
    if type(user_id) is not int or user_id <= 0 or not isinstance(login, str) or not login:
        raise ValueError("Invalid GitHub profile")
    return str(user_id), login


def exchange_tokens(settings, **grant) -> GitHubTokens:
    response = httpx.post("https://github.com/login/oauth/access_token", data={
        "client_id": settings.github_oauth_client_id, "client_secret": settings.github_oauth_client_secret,
        **grant,
    }, headers={"Accept": "application/json"}, timeout=8, follow_redirects=False, trust_env=False)
    if response.status_code in {200, 400, 401, 422}:
        data = response.json()
        if data.get("error") in ("bad_refresh_token", "invalid_grant", "expired_token", "invalid_refresh_token"):
            raise GitHubTokenRejected()
    response.raise_for_status()
    data = response.json()
    token = data.get("access_token")
    expected_prefix = "ghu_" if settings.github_app else "gho_"
    if not isinstance(token, str) or not token.startswith(expected_prefix):
        raise ValueError("Expected a GitHub user access token")
    age = int(data.get("expires_in", SESSION_AGE))
    if age <= 0:
        raise ValueError("Expired GitHub token")
    refresh = data.get("refresh_token")
    refresh_age = int(data.get("refresh_token_expires_in") or 0)
    now = int(time())
    return GitHubTokens(token, now + age, refresh if isinstance(refresh, str) and refresh_age > 0 else None,
                        now + refresh_age if refresh_age > 0 else 0)


def refresh_tokens(settings, refresh_token: str) -> GitHubTokens:
    return exchange_tokens(settings, grant_type="refresh_token", refresh_token=refresh_token)


def exchange_code(settings, code: str, verifier: str) -> GitHubSession:
    tokens = exchange_tokens(settings, code=code, redirect_uri=callback_url(settings), code_verifier=verifier)
    user_id, login = fetch_profile(tokens.access)
    now = int(time())
    expiration = (min(now + REFRESHABLE_SESSION_AGE, tokens.refresh_expires_at) if tokens.refresh
                  else min(now + SESSION_AGE, tokens.expires_at))
    return GitHubSession(user_id, login, tokens, expiration)


@router.get("/callback")
def callback(request: Request, state: str = "", code: str = "") -> RedirectResponse:
    settings = request.app.state.settings
    registry = request.app.state.github_sessions
    state_cookie = request.cookies.get(OAUTH_COOKIE, "")
    attempt = None
    if configured(settings) and state_cookie and compare_digest(state.encode(), state_cookie.encode()):
        attempt = registry.access(registry.attempts, state, remove=True)
    if attempt is None:
        event("github.login.failed", logging.WARNING, reason="invalid_state")
        raise HTTPException(400, "GITHUB_OAUTH_STATE_INVALID", headers=PRIVATE_HEADERS)
    destination = attempt.destination
    report = destination.startswith(("/token/", "/wallet/"))
    response = redirect(destination + ("?github=login_failed#ai" if report else "?github=login_failed"))
    if code:
        try:
            session = exchange_code(settings, code, attempt.verifier)
        except (httpx.HTTPError, ValueError, AttributeError, TypeError):
            event("github.login.failed", logging.WARNING, reason="exchange_failed")
        else:
            session_id = token_urlsafe(32)
            from app.wallet_access import current_wallet

            session = replace(session, wallet_address=current_wallet(request))
            registry.database.save(session_id, settings, session)
            revoke_session(registry.database, request.cookies.get(SESSION_COOKIE), "login_replaced")
            event("github.session.created")
            event("github.login.succeeded")
            response = redirect(destination + ("#ai" if report else ""))
            cookie(response, SESSION_COOKIE, session_id, max(1, session.expires_at - int(time())), settings.public_origin)
    else:
        event("github.login.failed", logging.WARNING, reason="missing_code")
    response.delete_cookie(OAUTH_COOKIE, secure=settings.public_origin.startswith("https://"), httponly=True)
    return response


@router.post("/logout", status_code=204)
def logout(request: Request) -> Response:
    require_origin(request)
    registry = request.app.state.github_sessions
    revoke_session(registry.database, request.cookies.get(SESSION_COOKIE), "logout")
    response = Response(status_code=204, headers=PRIVATE_HEADERS)
    response.delete_cookie(SESSION_COOKIE, secure=request.app.state.settings.public_origin.startswith("https://"),
                           httponly=True)
    return response
