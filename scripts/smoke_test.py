"""Deployment smoke test for Token AI API (TAI-38).

Usage:
    python scripts/smoke_test.py --base-url https://your-api.onrender.com
"""

import argparse
import sys
from base64 import b64encode

import httpx
from nacl.signing import SigningKey

SECRET_FIELD_MARKERS = ("api_key", "secret", "password", "token")
BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def wallet_address(key: bytes) -> str:
    number = int.from_bytes(key, "big")
    digits = []
    while number:
        number, remainder = divmod(number, 58)
        digits.append(BASE58_ALPHABET[remainder])
    return "1" * (len(key) - len(key.lstrip(b"\0"))) + "".join(reversed(digits))


def sign_in(client: httpx.Client, headers: dict) -> None:
    signer = SigningKey.generate()
    address = wallet_address(bytes(signer.verify_key))
    response = client.post("/api/auth/wallet/challenge", json={"address": address}, headers=headers)
    response.raise_for_status()
    challenge = response.json()
    signature = b64encode(signer.sign(challenge["message"].encode()).signature).decode()
    response = client.post("/api/auth/wallet/verify", headers=headers, json={
        "address": address, "nonce": challenge["nonce"], "signature": signature,
    })
    response.raise_for_status()


def run_smoke_test(client: httpx.Client) -> list[str]:
    """Execute deployment smoke checks against an HTTP(S) or ASGI client."""
    passed: list[str] = []

    health = client.get("/health")
    if health.status_code != 200 or health.json() != {"status": "ok"}:
        raise AssertionError(f"/health failed: {health.status_code} {health.text}")
    passed.append("GET /health -> 200 ok")

    ready = client.get("/health/ready")
    ready_body = ready.json()
    if ready.status_code != 200 or ready_body.get("status") != "ok" or ready_body.get("database") != "ok":
        raise AssertionError(f"/health/ready failed: {ready.status_code} {ready.text}")
    passed.append(
        f"GET /health/ready -> 200 ok (schema_version={ready_body.get('schema_version')})"
    )

    client_cfg = client.get("/api/client-config")
    if client_cfg.status_code != 200 or "apiBaseUrl" not in client_cfg.json():
        raise AssertionError(
            f"/api/client-config failed: {client_cfg.status_code} {client_cfg.text}"
        )
    lowered_keys = " ".join(k.lower() for k in client_cfg.json().keys())
    if any(marker in lowered_keys for marker in SECRET_FIELD_MARKERS):
        raise AssertionError("Secret-like key exposed in /api/client-config")
    passed.append("GET /api/client-config -> 200 browser-safe")

    session = client.get("/api/auth/wallet/session")
    session.raise_for_status()
    required = session.json()["required"]
    headers = {"Origin": str(client.base_url).rstrip("/")}
    if required:
        blocked = client.post("/analyses/token", json={"address": "invalid-address"}, headers=headers)
        if blocked.status_code != 401 or blocked.json() != {"detail": "WALLET_SIGN_IN_REQUIRED"}:
            raise AssertionError("Analysis must require wallet authentication")
        sign_in(client, headers)
    try:
        invalid = client.post("/analyses/token", json={"address": "invalid-address"}, headers=headers)
    finally:
        if required:
            client.post("/api/auth/wallet/logout", headers=headers).raise_for_status()
    if invalid.status_code != 422 or invalid.json() != {"detail": "INVALID_ADDRESS"}:
        raise AssertionError(
            f"Validation smoke check failed: {invalid.status_code} {invalid.text}"
        )
    passed.append("POST /analyses/token (invalid) -> 422 INVALID_ADDRESS" + (" after wallet sign-in" if required else ""))

    return passed


def main() -> int:
    parser = argparse.ArgumentParser(description="Run deployment smoke test against Token AI API.")
    parser.add_argument(
        "--base-url",
        default="http://127.0.0.1:8000",
        help="Base URL of the deployed API (default: http://127.0.0.1:8000)",
    )
    parser.add_argument("--timeout", type=float, default=10.0)
    args = parser.parse_args()

    with httpx.Client(base_url=args.base_url.rstrip("/"), timeout=args.timeout) as client:
        checks = run_smoke_test(client)
    for line in checks:
        print(f"[PASS] {line}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
