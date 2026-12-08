"""Persistent GitHub credentials, owner-scoped results and cross-worker leases."""

import base64
from contextlib import contextmanager
from dataclasses import dataclass, field
from hashlib import sha256
from hmac import digest
import json
from secrets import token_urlsafe
from time import time

from nacl.exceptions import CryptoError
from nacl.secret import SecretBox
from sqlalchemy import text

from app.ai_analysis import AIAnalysisResult


@dataclass(frozen=True)
class GitHubTokens:
    access: str = field(repr=False)
    expires_at: int
    refresh: str | None = field(default=None, repr=False)
    refresh_expires_at: int = 0


@dataclass(frozen=True)
class GitHubSession:
    user_id: str
    login: str
    tokens: GitHubTokens = field(repr=False)
    expires_at: int
    wallet_address: str | None = field(default=None, repr=False)

    @property
    def token(self) -> str:
        return self.tokens.access


def fingerprint(session_id: str) -> str:
    return sha256(session_id.encode()).hexdigest()


def cipher(settings) -> SecretBox:
    if settings.github_session_key:
        return SecretBox(base64.b64decode(settings.github_session_key, altchars=b"-_", validate=True))
    # Derive a separate encryption key from the high-entropy local registration secret.
    key = digest(settings.github_oauth_client_secret.encode(), b"token-ai/github-session/v1", "sha256")
    return SecretBox(key)


class GitHubDatabase:
    def __init__(self, engine):
        self.engine = engine

    def save(self, session_id, settings, session, *, replacing=None):
        key = fingerprint(session_id)
        plaintext = json.dumps(
            [key, settings.github_oauth_client_id, session.user_id, session.tokens.access, session.tokens.refresh,
             session.tokens.expires_at, session.tokens.refresh_expires_at, session.expires_at, session.wallet_address],
        ).encode()
        credentials = base64.urlsafe_b64encode(cipher(settings).encrypt(plaintext)).decode()
        values = {"key": key, "client": settings.github_oauth_client_id, "user": session.user_id,
                  "login": session.login, "credentials": credentials, "expires": session.expires_at}
        with self.engine.begin() as conn:
            if replacing is not None:
                result = conn.execute(text("""
                    UPDATE github_sessions
                    SET credentials=:credentials
                    WHERE session_hash=:key AND credentials=:previous
                """), {**values, "previous": replacing})
            else:
                conn.execute(text("DELETE FROM github_sessions WHERE expires_at <= :now"), {"now": int(time())})
                result = conn.execute(text("""
                    INSERT INTO github_sessions
                    (session_hash, client_id, user_id, login, credentials, expires_at)
                    VALUES (:key, :client, :user, :login, :credentials, :expires)
                """), values)
            return result.rowcount == 1

    def load(self, session_id, settings):
        key = fingerprint(session_id)
        with self.engine.connect() as conn:
            row = conn.execute(text("""
                SELECT * FROM github_sessions WHERE session_hash=:key AND client_id=:client
            """), {"key": key, "client": settings.github_oauth_client_id}).mappings().one_or_none()
        if row is None:
            return None, None
        try:
            binding = json.loads(cipher(settings).decrypt(base64.urlsafe_b64decode(row["credentials"])))
            if binding[:3] != [key, settings.github_oauth_client_id, row["user_id"]]:
                raise CryptoError()
        except (CryptoError, ValueError):
            return None, row["credentials"]
        tokens = GitHubTokens(binding[3], binding[5], binding[4], binding[6])
        return GitHubSession(row["user_id"], row["login"], tokens, binding[7], binding[8]), row["credentials"]

    def delete(self, session_id, *, previous=None):
        if not session_id:
            return False
        statement = "DELETE FROM github_sessions WHERE session_hash=:key"
        if previous is not None:
            statement += " AND credentials=:previous"
        with self.engine.begin() as conn:
            result = conn.execute(text(statement), {"key": fingerprint(session_id), "previous": previous})
            return result.rowcount == 1

    @contextmanager
    def lease(self, resource, seconds):
        holder = token_urlsafe(24)
        now = int(time())
        values = {"resource": resource, "holder": holder, "now": now, "expires": now + seconds}
        with self.engine.begin() as conn:
            result = conn.execute(text("""
                INSERT INTO github_leases (resource, holder, expires_at)
                VALUES (:resource, :holder, :expires)
                ON CONFLICT (resource) DO UPDATE SET holder=:holder, expires_at=:expires
                WHERE github_leases.expires_at <= :now
            """), values)
            acquired = result.rowcount == 1
        try:
            yield acquired
        finally:
            if acquired:
                with self.engine.begin() as conn:
                    conn.execute(text("DELETE FROM github_leases WHERE resource=:resource AND holder=:holder"), values)

    def analyses(self, user_id):
        return GitHubAnalysisStore(self.engine, user_id)


class GitHubAnalysisStore:
    def __init__(self, engine, user_id):
        self.engine = engine
        self.user_id = user_id

    def save(self, result: AIAnalysisResult):
        with self.engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO github_ai_analyses (id, user_id, address, analysed_at, result_json)
                VALUES (:id, :user, :address, :analysed_at, :result)
            """), {"id": result.id, "user": self.user_id, "address": result.address,
                   "analysed_at": result.analysed_at.isoformat(), "result": result.model_dump_json()})
        return result

    def _read(self, address, *, latest=False):
        statement = "SELECT result_json FROM github_ai_analyses WHERE user_id=:user"
        if address is not None:
            statement += " AND address=:address"
        statement += " ORDER BY analysed_at DESC, id DESC"
        if latest:
            statement += " LIMIT 1"
        with self.engine.connect() as conn:
            rows = conn.execute(text(statement), {"user": self.user_id, "address": address}).scalars()
            return [AIAnalysisResult.model_validate_json(row) for row in rows]

    def all(self):
        return self._read(None)

    def get_latest(self, address=None):
        return next(iter(self._read(address, latest=True)), None)
