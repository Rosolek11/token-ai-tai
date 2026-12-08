"""Lightweight, idempotent SQLAlchemy database migration runner.

Supports both SQLite (local/MVP) and PostgreSQL (production) without extra
dependencies. Run via CLI before starting the API server:

    python -m app.migrations
"""

from dataclasses import dataclass
from datetime import datetime, timezone
import os
import sys

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool


@dataclass(frozen=True)
class Migration:
    version: str
    name: str
    statements: tuple[str, ...]


MIGRATIONS: tuple[Migration, ...] = (
    Migration(
        version="001",
        name="create_analysis_history",
        statements=(
            """
            CREATE TABLE IF NOT EXISTS analysis_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                report_id VARCHAR(64) NOT NULL UNIQUE,
                address VARCHAR(64) NOT NULL,
                subject_type VARCHAR(16) NOT NULL,
                created_at TIMESTAMP NOT NULL,
                status VARCHAR(32) NOT NULL
            )
            """,
            "CREATE INDEX IF NOT EXISTS ix_analysis_history_report_id ON analysis_history (report_id)",
            "CREATE INDEX IF NOT EXISTS ix_analysis_history_address ON analysis_history (address)",
            "CREATE INDEX IF NOT EXISTS ix_analysis_history_subject_type ON analysis_history (subject_type)",
            "CREATE INDEX IF NOT EXISTS ix_analysis_history_created_at ON analysis_history (created_at)",
        ),
    ),
    Migration(
        version="002",
        name="create_ai_analyses",
        statements=(
            """
            CREATE TABLE IF NOT EXISTS ai_analyses (
                id TEXT PRIMARY KEY,
                address TEXT,
                prompt_version TEXT NOT NULL,
                analysed_at TEXT NOT NULL,
                score REAL NOT NULL,
                fact_ids_json TEXT NOT NULL,
                analysis TEXT NOT NULL,
                metrics_json TEXT NOT NULL DEFAULT '[]'
            )
            """,
        ),
    ),
    Migration(
        version="003",
        name="persist_github_sessions_and_owned_analyses",
        statements=(
            """CREATE TABLE IF NOT EXISTS github_sessions (
                session_hash VARCHAR(64) PRIMARY KEY,
                client_id VARCHAR(128) NOT NULL,
                user_id VARCHAR(32) NOT NULL,
                login VARCHAR(255) NOT NULL,
                credentials TEXT NOT NULL,
                expires_at BIGINT NOT NULL
            )""",
            "CREATE INDEX IF NOT EXISTS ix_github_sessions_expiry ON github_sessions (expires_at)",
            """CREATE TABLE IF NOT EXISTS github_ai_analyses (
                id VARCHAR(64) PRIMARY KEY,
                user_id VARCHAR(32) NOT NULL,
                address VARCHAR(80),
                analysed_at VARCHAR(64) NOT NULL,
                result_json TEXT NOT NULL
            )""",
            """CREATE INDEX IF NOT EXISTS ix_github_ai_analyses_owner_address_date
                ON github_ai_analyses (user_id, address, analysed_at)""",
            """CREATE TABLE IF NOT EXISTS github_leases (
                resource VARCHAR(128) PRIMARY KEY,
                holder VARCHAR(64) NOT NULL,
                expires_at BIGINT NOT NULL
            )""",
            "ALTER TABLE analysis_history ADD COLUMN github_user_id VARCHAR(32)",
            "CREATE INDEX IF NOT EXISTS ix_analysis_history_github_user_id ON analysis_history (github_user_id)",
        ),
    ),
    Migration(
        version="004",
        name="persist_wallet_sessions",
        statements=(
            """CREATE TABLE IF NOT EXISTS wallet_sessions (
                session_hash VARCHAR(64) PRIMARY KEY,
                address VARCHAR(44) NOT NULL,
                expires_at BIGINT NOT NULL
            )""",
            "CREATE INDEX IF NOT EXISTS ix_wallet_sessions_expiry ON wallet_sessions (expires_at)",
        ),
    ),
)

LATEST_SCHEMA_VERSION = MIGRATIONS[-1].version


def _adapt_sql_for_dialect(sql: str, dialect_name: str) -> str:
    if dialect_name == "postgresql":
        return sql.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY")
    return sql


def create_migration_engine(database_url: str) -> Engine:
    kwargs: dict[str, object] = {"future": True}
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if database_url in {"sqlite://", "sqlite:///:memory:"}:
            kwargs["poolclass"] = StaticPool
    return create_engine(database_url, **kwargs)


def run_migrations(database_url: str) -> list[str]:
    """Apply all pending migrations in order. Returns list of newly applied versions."""
    engine = create_migration_engine(database_url)
    try:
        return migrate(engine)
    finally:
        engine.dispose()


def migrate(engine: Engine) -> list[str]:
    applied_now: list[str] = []
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if dialect == "sqlite":
            conn.exec_driver_sql("BEGIN IMMEDIATE")
        elif dialect == "postgresql":
            conn.execute(text("SELECT pg_advisory_xact_lock(59362931)"))
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version VARCHAR(32) PRIMARY KEY,
                    name VARCHAR(128) NOT NULL,
                    applied_at VARCHAR(64) NOT NULL
                )
                """
            )
        )
        existing = {
            row[0]
            for row in conn.execute(text("SELECT version FROM schema_migrations"))
        }
        for migration in MIGRATIONS:
            if migration.version in existing:
                continue
            for statement in migration.statements:
                conn.execute(text(_adapt_sql_for_dialect(statement, dialect)))
            conn.execute(
                text(
                    """
                    INSERT INTO schema_migrations (version, name, applied_at)
                    VALUES (:version, :name, :applied_at)
                    """
                ),
                {
                    "version": migration.version,
                    "name": migration.name,
                    "applied_at": datetime.now(timezone.utc).isoformat(),
                },
            )
            applied_now.append(migration.version)
    return applied_now


def check_database_readiness(database_url: str) -> dict[str, object]:
    """Verify DB connectivity and return applied schema migration version."""
    engine = create_migration_engine(database_url)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            try:
                rows = conn.execute(
                    text("SELECT version FROM schema_migrations ORDER BY version ASC")
                ).fetchall()
                applied = [str(row[0]) for row in rows]
            except Exception:
                applied = []
        latest_applied = applied[-1] if applied else None
        return {
            "database": "ok",
            "schema_version": latest_applied,
            "migrations_up_to_date": latest_applied == LATEST_SCHEMA_VERSION,
        }
    finally:
        engine.dispose()


def main() -> int:
    database_url = os.environ.get("DATABASE_URL", "sqlite:///./token_ai.db")
    applied = run_migrations(database_url)
    if applied:
        print(f"Applied migrations: {', '.join(applied)}")
    else:
        print(f"Database already up to date (version {LATEST_SCHEMA_VERSION})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
