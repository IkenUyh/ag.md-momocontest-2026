"""Kết nối cơ sở dữ liệu SQLAlchemy theo DATABASE_URL (dùng PostgreSQL, vẫn hỗ trợ SQLite khi test)."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import BACKEND_DIR, settings


class Base(DeclarativeBase):
    """Lớp cơ sở cho mọi bảng SQLAlchemy."""


def _normalize_database_url(raw_url: str) -> str:
    """Chuẩn hóa DATABASE_URL sang driver psycopg cho PostgreSQL và đường dẫn tuyệt đối cho SQLite."""
    if raw_url.startswith("postgres://"):
        return "postgresql+psycopg://" + raw_url[len("postgres://") :]
    if raw_url.startswith("postgresql+psycopg2://"):
        return "postgresql+psycopg://" + raw_url[len("postgresql+psycopg2://") :]
    if raw_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + raw_url[len("postgresql://") :]

    if raw_url.startswith("sqlite:///") and not raw_url.startswith("sqlite:///:memory:"):
        db_path_str = raw_url[len("sqlite:///") :]
        db_path = Path(db_path_str)
        if not db_path.is_absolute():
            db_path = (BACKEND_DIR / db_path).resolve()
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{db_path}"

    return raw_url


def build_engine(database_url: str | None = None) -> Engine:
    url = _normalize_database_url(database_url or settings.database_url)
    is_sqlite = url.startswith("sqlite")
    if is_sqlite:
        engine = create_engine(
            url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )

        @event.listens_for(engine, "connect")
        def _enable_sqlite_fk(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return engine

    return create_engine(
        url,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=10,
    )


engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def init_db(target_engine: Engine | None = None) -> None:
    """Tạo các bảng trong cơ sở dữ liệu nếu chưa tồn tại."""
    # Import models để đăng ký metadata trước khi create_all
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=target_engine or engine)


def get_db() -> Generator[Session, None, None]:
    """Dependency cung cấp phiên làm việc SQLAlchemy cho từng request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

