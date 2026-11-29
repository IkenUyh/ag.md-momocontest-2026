"""Kết nối cơ sở dữ liệu SQLAlchemy theo DATABASE_URL (dùng PostgreSQL, vẫn hỗ trợ SQLite khi test)."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, inspect, text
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


def _ensure_schema_migrations(target_engine: Engine) -> None:
    """Bổ sung các cột mới cho bảng đã tồn tại từ bản trước (an toàn với cả Postgres và SQLite)."""
    inspector = inspect(target_engine)
    if "transfers" not in inspector.get_table_names():
        return
    columns = {col["name"] for col in inspector.get_columns("transfers")}
    needed = {"outcome": "VARCHAR(16)", "scheduled_at": "VARCHAR(40)"}
    missing = [(name, kind) for name, kind in needed.items() if name not in columns]
    if not missing:
        return

    if_not_exists = "IF NOT EXISTS " if target_engine.dialect.name == "postgresql" else ""
    with target_engine.begin() as conn:
        for name, kind in missing:
            conn.execute(text(f"ALTER TABLE transfers ADD COLUMN {if_not_exists}{name} {kind}"))


def init_db(target_engine: Engine | None = None) -> None:
    """Tạo các bảng trong cơ sở dữ liệu nếu chưa tồn tại và cập nhật cột mới."""
    # Import models để đăng ký metadata trước khi create_all
    import app.models  # noqa: F401

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    _ensure_schema_migrations(eng)


def get_db() -> Generator[Session, None, None]:
    """Dependency cung cấp phiên làm việc SQLAlchemy cho từng request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

