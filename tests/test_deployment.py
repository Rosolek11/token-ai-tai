"""Tests for production configuration, healthchecks, migrations, and smoke test (TAI-38)."""

from pathlib import Path
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app
from app.migrations import (
    LATEST_SCHEMA_VERSION,
    _adapt_sql_for_dialect,
    check_database_readiness,
    run_migrations,
)
from scripts.smoke_test import run_smoke_test

REPO_ROOT = Path(__file__).resolve().parents[1]


def test_migrations_apply_and_are_idempotent(tmp_path: Path) -> None:
    db_file = tmp_path / "deploy_test.db"
    database_url = f"sqlite:///{db_file.as_posix()}"

    first_run = run_migrations(database_url)
    assert first_run == ["001", "002", "003", "004"]

    second_run = run_migrations(database_url)
    assert second_run == []

    with sqlite3.connect(db_file) as conn:
        tables = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
    assert {"schema_migrations", "analysis_history", "ai_analyses", "github_sessions", "github_ai_analyses"}.issubset(tables)

    readiness = check_database_readiness(database_url)
    assert readiness == {
        "database": "ok",
        "schema_version": LATEST_SCHEMA_VERSION,
        "migrations_up_to_date": True,
    }


def test_postgresql_dialect_sql_adaptation() -> None:
    sql = "CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT)"
    assert "SERIAL PRIMARY KEY" in _adapt_sql_for_dialect(sql, "postgresql")
    assert "AUTOINCREMENT" in _adapt_sql_for_dialect(sql, "sqlite")


def test_production_config_requires_https_and_disables_local_setup(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("TAI_PUBLIC_ORIGIN", "http://localhost:8000")
    monkeypatch.setenv("GITHUB_LOCAL_SETUP", "0")
    with pytest.raises(ValueError, match="HTTPS"):
        Settings.from_env()

    monkeypatch.setenv("TAI_PUBLIC_ORIGIN", "https://api.token-ai.example")
    monkeypatch.setenv("GITHUB_LOCAL_SETUP", "1")
    with pytest.raises(ValueError, match="GITHUB_LOCAL_SETUP"):
        Settings.from_env()

    monkeypatch.setenv("GITHUB_LOCAL_SETUP", "0")
    settings = Settings.from_env()
    assert settings.app_env == "production"
    assert settings.public_origin == "https://api.token-ai.example"
    assert settings.github_local_setup is False


def test_invalid_app_env_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "unknown-env")
    with pytest.raises(ValueError, match="APP_ENV"):
        Settings.from_env()


def test_health_ready_endpoint_and_smoke_test(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "smoke.db"
    database_url = f"sqlite:///{db_file.as_posix()}"
    run_migrations(database_url)

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DATABASE_URL", database_url)
    monkeypatch.setenv("TAI_PUBLIC_ORIGIN", "https://api.token-ai.example")
    monkeypatch.setenv("GITHUB_LOCAL_SETUP", "0")
    monkeypatch.setenv("SOLSCAN_API_KEY", "secret-never-exposed")

    original_settings = app.state.settings
    app.state.settings = Settings.from_env()
    try:
        client = TestClient(app, base_url="https://api.token-ai.example")
        ready = client.get("/health/ready")
        assert ready.status_code == 200
        body = ready.json()
        assert body["status"] == "ok"
        assert body["database"] == "ok"
        assert body["environment"] == "production"
        assert body["schema_version"] == LATEST_SCHEMA_VERSION
        assert body["migrations_up_to_date"] is True
        assert "secret-never-exposed" not in ready.text

        checks = run_smoke_test(client)
        assert len(checks) == 4
    finally:
        app.state.settings = original_settings


def test_health_ready_returns_503_when_database_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def broken_readiness(_: str) -> dict[str, object]:
        raise RuntimeError("db connection refused")

    monkeypatch.setattr("app.main.check_database_readiness", broken_readiness)
    client = TestClient(app)
    response = client.get("/health/ready")
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"
    assert response.json()["database"] == "unavailable"


def test_deployment_manifests_configure_migrations_healthcheck_and_external_secrets() -> None:
    dockerfile = (REPO_ROOT / "Dockerfile").read_text(encoding="utf-8")
    assert "HEALTHCHECK" in dockerfile
    assert "/health/ready" in dockerfile
    assert "python -m app.migrations" in dockerfile
    assert "USER appuser" in dockerfile

    dockerignore = (REPO_ROOT / ".dockerignore").read_text(encoding="utf-8")
    assert ".env" in dockerignore
    assert "*.db" in dockerignore

    compose = (REPO_ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    assert "/health/ready" in compose
    assert "healthcheck:" in compose

    render_yaml = (REPO_ROOT / "render.yaml").read_text(encoding="utf-8")
    assert "healthCheckPath: /health/ready" in render_yaml
    assert "preDeployCommand: python -m app.migrations" in render_yaml
    for secret_key in (
        "DATABASE_URL",
        "RUGCHECK_API_KEY",
        "SOLSCAN_API_KEY",
        "GMGN_API_KEY",
        "AI_API_KEY",
        "OPENROUTER_API_KEY",
        "GITHUB_OAUTH_CLIENT_SECRET",
    ):
        assert f"key: {secret_key}" in render_yaml
    assert "sync: false" in render_yaml
