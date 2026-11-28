"""Kiểm thử chuyển đổi cấu hình và schema sang PostgreSQL (kèm tương thích SQLite)."""

from __future__ import annotations

import os
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateTable

from app import db
from app.db import Base, _normalize_database_url, build_engine, get_db, init_db
from app.main import app
from app.models import CaseModel, TransferModel
from app.seed import seed_demo_data


def test_psycopg_driver_installed() -> None:
    assert psycopg.__version__


def test_normalize_database_url_variants(tmp_path: Path) -> None:
    assert (
        _normalize_database_url("postgres://u:p@db.example.com:5432/momo_antiscam?sslmode=require")
        == "postgresql+psycopg://u:p@db.example.com:5432/momo_antiscam?sslmode=require"
    )
    assert (
        _normalize_database_url("postgresql://u:p@localhost:5432/momo_antiscam")
        == "postgresql+psycopg://u:p@localhost:5432/momo_antiscam"
    )
    assert (
        _normalize_database_url("postgresql+psycopg2://u:p@localhost:5432/momo_antiscam")
        == "postgresql+psycopg://u:p@localhost:5432/momo_antiscam"
    )
    assert (
        _normalize_database_url("postgresql+psycopg://u:p@localhost:5432/momo?sslmode=require")
        == "postgresql+psycopg://u:p@localhost:5432/momo?sslmode=require"
    )
    assert _normalize_database_url("sqlite:///:memory:") == "sqlite:///:memory:"

    sqlite_url = _normalize_database_url("sqlite:///./data/custom_test.db")
    assert sqlite_url.startswith("sqlite:///")
    assert Path(sqlite_url[len("sqlite:///") :]).is_absolute()


def test_postgresql_ddl_compiles_with_bigint_amounts() -> None:
    dialect = postgresql.dialect()
    compiled = {
        table.name: str(CreateTable(table).compile(dialect=dialect))
        for table in Base.metadata.sorted_tables
    }
    expected_tables = {
        "cases",
        "evidences",
        "transfers",
        "transfer_turns",
        "shares",
        "reports",
        "predictions",
        "case_entities",
    }
    assert expected_tables.issubset(compiled.keys())

    assert "max_amount BIGINT" in compiled["cases"]
    assert "amount BIGINT" in compiled["transfers"]
    assert "outcome VARCHAR(16)" in compiled["transfers"]
    assert "lost_amount BIGINT" in compiled["reports"]
    assert "FOREIGN KEY(case_id) REFERENCES cases (id) ON DELETE CASCADE" in compiled["predictions"]
    assert "ON DELETE CASCADE" in compiled["case_entities"]


def test_big_amount_roundtrip(tmp_path: Path) -> None:
    test_engine = build_engine(f"sqlite:///{tmp_path / 'bigint.db'}")
    init_db(test_engine)
    TestSession = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)
    big_amount = 5_000_000_000

    with TestSession() as session:
        session.add(
            CaseModel(
                id="case-bigint",
                device_id="dev-1",
                title="Kiểm tra số tiền lớn",
                channel="zalo",
                created_at="2026-11-25T23:00:00+07:00",
                updated_at="2026-11-25T23:00:00+07:00",
                risk_level="danger",
                max_amount=big_amount,
                reported=False,
                is_demo=False,
            )
        )
        session.add(
            TransferModel(
                id="tr-bigint",
                device_id="dev-1",
                case_id="case-bigint",
                amount=big_amount,
                recipient_name="NGUYEN VAN GIA",
                recipient_account="0000 1111 2222",
                note="test",
                status="pass",
                created_at="2026-11-25T23:00:00+07:00",
            )
        )
        session.commit()

    with TestSession() as session:
        case_row = session.get(CaseModel, "case-bigint")
        transfer_row = session.get(TransferModel, "tr-bigint")
        assert case_row is not None and case_row.max_amount == big_amount
        assert transfer_row is not None and transfer_row.amount == big_amount

    test_engine.dispose()


def test_health_returns_500_when_db_unavailable() -> None:
    class BrokenSession:
        def execute(self, _stmt):
            raise SQLAlchemyError("connection refused")

    def override_broken_db():
        yield BrokenSession()

    app.dependency_overrides[get_db] = override_broken_db
    try:
        with TestClient(app) as client:
            res = client.get("/api/health")
        assert res.status_code == 500
        body = res.json()
        assert body["error"]["code"] == "INTERNAL_ERROR"
        assert "cơ sở dữ liệu" in body["error"]["message"]
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_live_postgres_when_configured() -> None:
    pg_url = os.getenv("TEST_POSTGRES_URL", "").strip()
    if not pg_url:
        pytest.skip("Chưa đặt TEST_POSTGRES_URL để chạy kiểm thử PostgreSQL trực tiếp.")

    pg_engine = db.build_engine(pg_url)
    try:
        init_db(pg_engine)
        PgSession = sessionmaker(bind=pg_engine, autoflush=False, autocommit=False)
        with PgSession() as session:
            assert session.execute(text("SELECT 1")).scalar() == 1
            seed_demo_data(session)
            assert session.get(CaseModel, "demo-cong-an") is not None
    finally:
        pg_engine.dispose()

