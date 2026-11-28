"""Kiểm thử khung FastAPI, SQLite, CORS, X-Device-Id và chuẩn lỗi."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import inspect

from app.db import engine, init_db
from app.main import app
from app.services.ai_bridge import load_ai_analyze_module
from app.time_utils import now_iso


def test_health_endpoint() -> None:
    with TestClient(app) as client:
        res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_root_endpoint_returns_service_info() -> None:
    with TestClient(app) as client:
        res = client.get("/")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_missing_device_id_returns_400() -> None:
    with TestClient(app) as client:
        res = client.get("/api/cases")
    assert res.status_code == 400
    body = res.json()
    assert body["error"]["code"] == "MISSING_DEVICE_ID"
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]


def test_invalid_json_returns_422_validation_error() -> None:
    with TestClient(app) as client:
        res = client.post(
            "/api/cases",
            headers={"X-Device-Id": "test-device-1", "Content-Type": "application/json"},
            content="{invalid-json",
        )
    assert res.status_code == 422
    body = res.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]


def test_invalid_case_payload_returns_422_validation_error() -> None:
    with TestClient(app) as client:
        res = client.post(
            "/api/cases",
            headers={"X-Device-Id": "test-device-1"},
            json={"title": "   ", "channel": "invalid-channel"},
        )
    assert res.status_code == 422
    body = res.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"


def test_cors_preflight_allows_x_device_id() -> None:
    with TestClient(app) as client:
        res = client.options(
            "/api/cases",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "X-Device-Id, Content-Type",
            },
        )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"
    allowed_headers = (res.headers.get("access-control-allow-headers") or "").lower()
    assert "x-device-id" in allowed_headers


def test_public_routes_exempt_from_device_id() -> None:
    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/ops/cases").status_code == 200
        assert client.get("/api/scenarios").status_code == 200
        assert client.get("/api/lookup", params={"q": "0900 000 999"}).status_code == 200
        share_res = client.get("/api/share/khong-ton-tai")
        assert share_res.status_code == 404
        assert share_res.json()["error"]["code"] == "SHARE_NOT_FOUND"
        upload_res = client.get("/api/uploads/khong-ton-tai.png")
        assert upload_res.status_code == 404
        assert upload_res.json()["error"]["code"] != "MISSING_DEVICE_ID"


def test_create_and_list_case_with_iso_vn_time() -> None:
    device_id = "test-device-smoke"
    with TestClient(app) as client:
        create_res = client.post(
            "/api/cases",
            headers={"X-Device-Id": device_id},
            json={"title": "Người lạ tự xưng giao hàng", "channel": "zalo"},
        )
        assert create_res.status_code == 201
        created = create_res.json()
        assert created["created_at"].endswith("+07:00")
        assert created["updated_at"].endswith("+07:00")
        assert created["risk_level"] == "safe"
        assert created["evidence"] == []
        assert created["analysis"] is None
        assert created["timeline"] == []

        list_res = client.get("/api/cases", headers={"X-Device-Id": device_id})
        assert list_res.status_code == 200
        ids = [item["id"] for item in list_res.json()["items"]]
        assert created["id"] in ids


def test_database_tables_and_ai_import_and_time_utils() -> None:
    init_db()
    tables = set(inspect(engine).get_table_names())
    expected = {"cases", "evidences", "transfers", "transfer_turns", "shares", "reports"}
    assert expected.issubset(tables)

    ts = now_iso()
    assert ts.endswith("+07:00")

    ai_analyze = load_ai_analyze_module()
    assert callable(ai_analyze.analyze_evidence)

