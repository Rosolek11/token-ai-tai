"""Solana message-signature login. XYZ access tiers are a future policy."""

from base64 import b64decode
from binascii import Error as Base64Error
from collections import OrderedDict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from re import fullmatch
from secrets import compare_digest, token_urlsafe
from threading import Lock
from time import monotonic, time
from urllib.parse import urlencode, urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from nacl.exceptions import BadSignatureError
from nacl.signing import VerifyKey
from pydantic import BaseModel, Field
from sqlalchemy import text
from starlette.concurrency import run_in_threadpool

from app import github_auth
from app.github_storage import fingerprint

router = APIRouter(prefix="/api/auth/wallet")
PRIVATE = {"Cache-Control": "no-store"}
SESSION = "tai_wallet_session"
CHALLENGE = "tai_wallet_challenge"
CHALLENGE_TTL = 300
SESSION_TTL = 30 * 24 * 60 * 60
ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
XYZ_TIERS = ((25, 5), (40, 10), (80, 30), (150, 60), (300, 100))


def public_key(address: str) -> bytes:
    if not fullmatch(r"[1-9A-HJ-NP-Za-km-z]{32,44}", address):
        raise ValueError("Invalid Solana address")
    value = 0
    for character in address:
        value = value * 58 + ALPHABET.index(character)
    decoded = b"\x00" * (len(address) - len(address.lstrip("1")))
    decoded += value.to_bytes((value.bit_length() + 7) // 8, "big")
    if len(decoded) != 32:
        raise ValueError("Invalid Solana address")
    return decoded


@dataclass(frozen=True)
class WalletChallenge:
    expires: float
    address: str
    nonce: str
    message: str


class WalletAccess:
    def __init__(self, engine):
        self.engine = engine
        self.challenges: OrderedDict[str, WalletChallenge] = OrderedDict()
        self.lock = Lock()

    def add(self, records, value, capacity):
        key = token_urlsafe(32)
        with self.lock:
            for entry in list(records):
                if records[entry].expires <= monotonic():
                    del records[entry]
            records[key] = value
            while len(records) > capacity:
                records.popitem(last=False)
        return key

    def find(self, records, key, *, consume=False):
        with self.lock:
            value = records.get(key)
            if value and (consume or value.expires <= monotonic()):
                del records[key]
            return value if value and value.expires > monotonic() else None

    def session_address(self, key: str | None) -> str | None:
        if not key or not fullmatch(r"[A-Za-z0-9_-]{43}", key):
            return None
        with self.engine.connect() as conn:
            return conn.execute(text("""SELECT address FROM wallet_sessions
                WHERE session_hash=:key AND expires_at>:now"""), {"key": fingerprint(key), "now": int(time())}).scalar_one_or_none()

    def begin_session(self, address: str, previous: str | None) -> str:
        key = token_urlsafe(32)
        now = int(time())
        with self.engine.begin() as conn:
            conn.execute(text("DELETE FROM wallet_sessions WHERE expires_at<=:now"), {"now": now})
            if previous:
                conn.execute(text("DELETE FROM wallet_sessions WHERE session_hash=:key"), {"key": fingerprint(previous)})
            conn.execute(text("""INSERT INTO wallet_sessions (session_hash, address, expires_at)
                VALUES (:key, :address, :expires)"""),
                {"key": fingerprint(key), "address": address, "expires": now + SESSION_TTL})
        return key

    def revoke_session(self, key: str | None) -> None:
        if key:
            with self.engine.begin() as conn:
                conn.execute(text("DELETE FROM wallet_sessions WHERE session_hash=:key"), {"key": fingerprint(key)})


def current_wallet(request: Request) -> str | None:
    if not hasattr(request.state, "wallet_address"):
        request.state.wallet_address = request.app.state.wallet_access.session_address(request.cookies.get(SESSION))
    return request.state.wallet_address


def require_origin(request: Request) -> str:
    origin = request.app.state.settings.public_origin
    if request.headers.get("origin") != origin or request.url.netloc != urlsplit(origin).netloc:
        raise HTTPException(403, "WALLET_ORIGIN_REQUIRED", headers=PRIVATE)
    return origin


def set_cookie(response: Response, name: str, value: str, age: int, origin: str) -> None:
    response.set_cookie(name, value, max_age=age, httponly=True, secure=origin.startswith("https:"), samesite="lax")


def clear_copilot_session(
    request: Request, response: Response, origin: str, *, verified_wallet: str | None = None,
) -> None:
    registry = request.app.state.github_sessions
    session_id = request.cookies.get(github_auth.SESSION_COOKIE)
    session = None
    if verified_wallet and session_id:
        session, _ = registry.database.load(session_id, request.app.state.settings)
    if not session or session.wallet_address != verified_wallet:
        github_auth.revoke_session(registry.database, session_id, "wallet_session_changed")
        response.delete_cookie(github_auth.SESSION_COOKIE, secure=origin.startswith("https:"), httponly=True)
    for cookie, attempts in ((github_auth.OAUTH_COOKIE, registry.attempts), (github_auth.SETUP_COOKIE, registry.setups)):
        registry.access(attempts, request.cookies.get(cookie), remove=True)
        response.delete_cookie(cookie, secure=origin.startswith("https:"), httponly=True)


class AddressInput(BaseModel):
    address: str = Field(min_length=32, max_length=44)


class VerifyInput(AddressInput):
    nonce: str = Field(min_length=43, max_length=43, pattern=r"^[A-Za-z0-9_-]+$")
    signature: str = Field(min_length=88, max_length=88)


@router.get("/session")
def status(request: Request, response: Response) -> dict:
    response.headers.update(PRIVATE)
    return {"required": request.app.state.settings.wallet_auth_required, "address": current_wallet(request),
            "membership": {"token": "XYZ", "network": "Solana", "status": "planned",
                           "tiers": [{"minUsd": usd, "usesPerWeek": uses} for usd, uses in XYZ_TIERS]}}


@router.get("/github")
def linked_github(request: Request, response: Response) -> dict:
    address = current_wallet(request)
    if not address:
        raise HTTPException(401, "WALLET_SIGN_IN_REQUIRED", headers=PRIVATE)
    session = github_auth.current_session(request) if github_auth.configured(request.app.state.settings) else None
    response.headers.update(PRIVATE)
    return {"login": session.login if session and session.wallet_address == address else None}


@router.post("/challenge")
def challenge(payload: AddressInput, request: Request, response: Response) -> dict:
    origin = require_origin(request)
    try:
        public_key(payload.address)
    except ValueError as error:
        raise HTTPException(422, "INVALID_ADDRESS", headers=PRIVATE) from error
    access = request.app.state.wallet_access
    access.find(access.challenges, request.cookies.get(CHALLENGE), consume=True)
    now = datetime.now(timezone.utc)
    nonce = token_urlsafe(32)
    message = (f"Token AI sign-in\n\nWallet: {payload.address}\nURI: {origin}\n"
               f"Network: Solana mainnet\nNonce: {nonce}\nIssued at: {now.isoformat()}\n"
               f"Expires at: {(now + timedelta(seconds=CHALLENGE_TTL)).isoformat()}\n\n"
               "Sign this message to open Token AI. This signature does not authorize a transaction.")
    key = access.add(access.challenges, WalletChallenge(monotonic() + CHALLENGE_TTL, payload.address, nonce, message), 2048)
    response.headers.update(PRIVATE)
    set_cookie(response, CHALLENGE, key, CHALLENGE_TTL, origin)
    return {"nonce": nonce, "message": message}


@router.post("/verify")
def verify(payload: VerifyInput, request: Request, response: Response) -> dict:
    origin = require_origin(request)
    access = request.app.state.wallet_access
    pending = access.find(access.challenges, request.cookies.get(CHALLENGE), consume=True)
    if not pending or pending.address != payload.address or not compare_digest(pending.nonce, payload.nonce):
        raise HTTPException(401, "WALLET_CHALLENGE_INVALID", headers=PRIVATE)
    try:
        signature = b64decode(payload.signature, validate=True)
        VerifyKey(public_key(pending.address)).verify(pending.message.encode(), signature)
    except (ValueError, Base64Error, BadSignatureError) as error:
        raise HTTPException(401, "WALLET_SIGNATURE_INVALID", headers=PRIVATE) from error

    session_id = access.begin_session(pending.address, request.cookies.get(SESSION))
    response.headers.update(PRIVATE)
    set_cookie(response, SESSION, session_id, SESSION_TTL, origin)
    clear_copilot_session(request, response, origin, verified_wallet=pending.address)
    response.delete_cookie(CHALLENGE, secure=origin.startswith("https:"), httponly=True)
    return {"address": pending.address}


@router.post("/logout", status_code=204)
def logout(request: Request) -> Response:
    origin = require_origin(request)
    access = request.app.state.wallet_access
    access.revoke_session(request.cookies.get(SESSION))
    access.find(access.challenges, request.cookies.get(CHALLENGE), consume=True)
    response = Response(status_code=204, headers=PRIVATE)
    clear_copilot_session(request, response, origin)
    for cookie in (SESSION, CHALLENGE):
        response.delete_cookie(cookie, secure=origin.startswith("https:"), httponly=True)
    return response


def tool_page(path: str) -> bool:
    return path in {"/analysis", "/history"} or path.startswith(("/token/", "/wallet/"))


def access_url(request: Request) -> str:
    origin = request.app.state.settings.public_origin
    destination = request.url.path
    if request.url.query:
        destination += "?" + request.url.query
    return origin + "/access?" + urlencode({"next": destination})


async def protect_tools(request: Request, call_next):
    if not request.app.state.settings.wallet_auth_required:
        return await call_next(request)
    path = request.url.path.rstrip("/")
    page = tool_page(path)
    api = path.startswith(("/analyses/", "/api/tokens/", "/api/wallets/")) or path == "/api/token-analyses"
    if not (page or api):
        return await call_next(request)
    origin = request.app.state.settings.public_origin
    address = await run_in_threadpool(current_wallet, request)
    if page and (request.url.netloc != urlsplit(origin).netloc or not address):
        return RedirectResponse(access_url(request), status_code=303, headers=PRIVATE)
    if api and not address:
        return JSONResponse({"detail": "WALLET_SIGN_IN_REQUIRED"}, status_code=401, headers=PRIVATE)
    if api and request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.headers.get("origin") != origin:
        return JSONResponse({"detail": "WALLET_ORIGIN_REQUIRED"}, status_code=403, headers=PRIVATE)
    response = await call_next(request)
    response.headers.update(PRIVATE)
    return response
