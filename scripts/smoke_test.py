"""Deployment smoke test for Token AI API (TAI-38).

Usage:
    python scripts/smoke_test.py --base-url https://your-api.onrender.com
"""

import argparse
import sys

import httpx

SECRET_FIELD_MARKERS = ("api_key", "secret", "password", "token")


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

    invalid = client.post("/analyses/token", json={"address": "invalid-address"})
    if invalid.status_code != 422 or invalid.json() != {"detail": "INVALID_ADDRESS"}:
        raise AssertionError(
            f"Validation smoke check failed: {invalid.status_code} {invalid.text}"
        )
    passed.append("POST /analyses/token (invalid) -> 422 INVALID_ADDRESS")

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
