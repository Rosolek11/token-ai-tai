"""Persistent SQLAlchemy store for analysis history metadata.

Stores only public analysis metadata (report_id, address, subject_type,
created_at, status). API keys, secrets, and private wallet data are never stored.
"""

from datetime import datetime, timezone
from math import ceil
from typing import Literal

from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import DateTime, Integer, String, create_engine, func, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool

SubjectType = Literal["token", "wallet"]


class HistoryBase(DeclarativeBase):
    pass


class AnalysisHistoryRecord(HistoryBase):
    __tablename__ = "analysis_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    report_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    address: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    subject_type: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False)


class AnalysisHistoryEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_id: str
    address: str
    subject_type: SubjectType
    created_at: datetime
    status: str


class AnalysisHistoryPage(BaseModel):
    items: list[AnalysisHistoryEntry] = Field(default_factory=list)
    total: int
    page: int
    page_size: int
    total_pages: int
    has_next: bool
    has_prev: bool


def _to_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _create_history_engine(database_url: str) -> Engine:
    kwargs: dict[str, object] = {"future": True}
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if database_url in {"sqlite://", "sqlite:///:memory:"}:
            kwargs["poolclass"] = StaticPool
    return create_engine(database_url, **kwargs)


class AnalysisHistoryStore:
    """SQLAlchemy-backed persistence for public analysis history records."""

    def __init__(self, database_url: str) -> None:
        self.database_url = database_url
        self.engine = _create_history_engine(database_url)
        HistoryBase.metadata.create_all(self.engine)

    def save(
        self,
        *,
        report_id: str,
        address: str,
        subject_type: SubjectType,
        created_at: datetime,
        status: str,
    ) -> AnalysisHistoryEntry:
        if subject_type not in {"token", "wallet"}:
            raise ValueError("subject_type must be 'token' or 'wallet'")
        normalized_created_at = _to_utc(created_at)
        record = AnalysisHistoryRecord(
            report_id=report_id,
            address=address,
            subject_type=subject_type,
            created_at=normalized_created_at,
            status=status,
        )
        with Session(self.engine) as session:
            session.add(record)
            session.commit()
            session.refresh(record)
            return self._to_entry(record)

    def list_entries(
        self,
        *,
        page: int = 1,
        page_size: int = 20,
        subject_type: SubjectType | None = None,
        address: str | None = None,
    ) -> AnalysisHistoryPage:
        if page < 1:
            raise ValueError("page must be >= 1")
        if not 1 <= page_size <= 100:
            raise ValueError("page_size must be between 1 and 100")

        filters = []
        if subject_type is not None:
            filters.append(AnalysisHistoryRecord.subject_type == subject_type)
        if address is not None:
            filters.append(AnalysisHistoryRecord.address == address)

        with Session(self.engine) as session:
            count_stmt = select(func.count()).select_from(AnalysisHistoryRecord)
            if filters:
                count_stmt = count_stmt.where(*filters)
            total = int(session.execute(count_stmt).scalar_one())

            offset = (page - 1) * page_size
            items_stmt = (
                select(AnalysisHistoryRecord)
                .order_by(
                    AnalysisHistoryRecord.created_at.desc(),
                    AnalysisHistoryRecord.id.desc(),
                )
                .offset(offset)
                .limit(page_size)
            )
            if filters:
                items_stmt = items_stmt.where(*filters)
            rows = session.execute(items_stmt).scalars().all()
            items = [self._to_entry(row) for row in rows]

        total_pages = ceil(total / page_size) if total > 0 else 0
        return AnalysisHistoryPage(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            has_next=page < total_pages,
            has_prev=page > 1 and total > 0,
        )

    def get_by_report_id(self, report_id: str) -> AnalysisHistoryEntry | None:
        with Session(self.engine) as session:
            stmt = select(AnalysisHistoryRecord).where(
                AnalysisHistoryRecord.report_id == report_id
            )
            row = session.execute(stmt).scalar_one_or_none()
            return self._to_entry(row) if row is not None else None

    def close(self) -> None:
        self.engine.dispose()

    @staticmethod
    def _to_entry(record: AnalysisHistoryRecord) -> AnalysisHistoryEntry:
        return AnalysisHistoryEntry(
            report_id=record.report_id,
            address=record.address,
            subject_type=record.subject_type,  # type: ignore[arg-type]
            created_at=_to_utc(record.created_at),
            status=record.status,
        )


def get_history_store(request: Request) -> AnalysisHistoryStore:
    return request.app.state.history_store
