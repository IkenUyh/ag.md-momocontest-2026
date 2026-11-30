"""Kiểm thử dữ liệu demo, bảo vệ hồ sơ mẫu, giới hạn IP (429 RATE_LIMITED) và rà bảo mật."""

from __future__ import annotations

import ast
import re
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.models import CaseModel, count_evidences_for_cases
from app.seed import seed_demo_data


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_sec.db"
    upload_dir = tmp_path / "uploads"

    test_engine = db.build_engine(f"sqlite:///{db_file}")
    test_session_local = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    monkeypatch.setattr(db, "engine", test_engine)
    monkeypatch.setattr(db, "SessionLocal", test_session_local)
    monkeypatch.setattr(main, "SessionLocal", test_session_local)
    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            use_mock_ai=True,
            upload_dir=str(upload_dir),
            frontend_url="",
            rate_limit_ai_per_minute=20,
            rate_limit_write_per_minute=30,
            rate_limit_window_seconds=60,
        ),
    )

    def _override_get_db():
        session = test_session_local()
        try:
            yield session
        finally:
            session.close()

    main.app.dependency_overrides[db.get_db] = _override_get_db
    db.init_db(test_engine)
    with test_session_local() as session:
        seed_demo_data(session)

    try:
        with TestClient(main.app) as test_client:
            yield test_client, test_session_local
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def test_seed_demo_data_idempotent_and_protects_demo_cases(env_setup) -> None:
    client, session_local = env_setup

    # Gọi seed lại nhiều lần không lỗi và không nhân đôi
    with session_local() as session:
        seed_demo_data(session)
        seed_demo_data(session)
        counts = count_evidences_for_cases(session, ["demo-cong-an", "demo-dau-tu", "demo-an-toan"])
        assert counts == {"demo-cong-an": 2, "demo-dau-tu": 4, "demo-an-toan": 1}

    # Link chia sẻ mẫu còn hạn sau ngày 15/12/2026 và link hết hạn trả 410
    valid_share = client.get("/api/share/demo-share-cong-an")
    assert valid_share.status_code == 200
    assert valid_share.json()["expires_at"] > "2026-12-15T00:00:00+07:00"

    expired_share = client.get("/api/share/demo-share-het-han")
    assert expired_share.status_code == 410
    assert expired_share.json()["error"]["code"] == "SHARE_EXPIRED"

    # Không cho thêm bằng chứng làm hỏng hồ sơ demo gốc
    headers = {"X-Device-Id": "judge-device-1"}
    mutate_res = client.post(
        "/api/cases/demo-cong-an/evidence",
        headers=headers,
        data={"kind": "text", "content": "Thử sửa hồ sơ mẫu"},
    )
    assert mutate_res.status_code == 422
    assert mutate_res.json()["error"]["code"] == "VALIDATION_ERROR"

    # Giám khảo vẫn lập được báo cáo giờ vàng và tạo link chia sẻ từ hồ sơ demo,
    # nhưng dữ liệu gốc (reported, max_amount) của hồ sơ demo không bị ghi đè.
    rep_res = client.post(
        "/api/cases/demo-cong-an/report",
        headers=headers,
        json={"lost_amount": 99_000_000},
    )
    assert rep_res.status_code == 200
    assert "99.000.000đ" in rep_res.json()["ops_summary"]

    with session_local() as session:
        demo_row = session.get(CaseModel, "demo-cong-an")
        assert demo_row is not None
        assert demo_row.reported is False
        assert demo_row.max_amount is None

    share_res = client.post("/api/cases/demo-cong-an/share", headers=headers)
    assert share_res.status_code == 201


def test_rate_limit_enforced_per_ip_on_ai_endpoints(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            rate_limit_ai_per_minute=3,
            rate_limit_window_seconds=60,
        ),
    )

    device_headers = {"X-Device-Id": "dev-rate-limit"}
    case_id = client.post(
        "/api/cases",
        headers=device_headers,
        json={"title": "Hồ sơ test rate limit", "channel": "zalo"},
    ).json()["id"]

    ip_a = {**device_headers, "X-Forwarded-For": "203.0.113.10"}
    ip_b = {**device_headers, "X-Forwarded-For": "203.0.113.11"}

    # 3 lượt đầu tiên trên cùng 1 IP qua được ngưỡng 3 lượt/phút
    r1 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=ip_a,
        data={"kind": "text", "content": "Xin chào bạn"},
    )
    r2 = client.post(
        "/api/transfers/check",
        headers=ip_a,
        json={
            "amount": 150_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "Tien hang",
        },
    )
    r3 = client.post(
        f"/api/cases/{case_id}/report",
        headers=ip_a,
        json={},
    )
    assert (r1.status_code, r2.status_code, r3.status_code) == (200, 200, 200)

    # Lượt thứ 4 dù giả mạo thêm IP đầu trong X-Forwarded-For vẫn bị chặn theo IP cuối (203.0.113.10)
    r4 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={**device_headers, "X-Forwarded-For": "198.51.100.1, 203.0.113.10"},
        data={"kind": "text", "content": "Gửi quá nhanh"},
    )
    assert r4.status_code == 429
    assert r4.json() == {
        "error": {
            "code": "RATE_LIMITED",
            "message": "Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.",
        }
    }

    r5 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={**device_headers, "X-Forwarded-For": "198.51.100.2, 203.0.113.10"},
        data={"kind": "text", "content": "Đổi IP giả đầu header vẫn phải bị chặn"},
    )
    assert r5.status_code == 429

    # IP cuối khác không bị ảnh hưởng
    other_ip_res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=ip_b,
        data={"kind": "text", "content": "IP khác vẫn gọi bình thường"},
    )
    assert other_ip_res.status_code == 200

    # Các endpoint đọc không gọi AI vẫn hoạt động với IP đang bị giới hạn AI
    assert client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.10"}).status_code == 200
    assert client.get("/api/ops/cases", headers={"X-Forwarded-For": "203.0.113.10"}).status_code == 200


def test_rate_limit_enforced_per_ip_on_write_endpoints(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    monkeypatch.setenv("RATE_LIMIT_WRITE_PER_MINUTE", "15")
    assert config.load_settings().rate_limit_write_per_minute == 15

    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            rate_limit_ai_per_minute=20,
            rate_limit_write_per_minute=2,
            rate_limit_window_seconds=60,
        ),
    )

    device_headers = {"X-Device-Id": "dev-write-rate-limit"}
    ip_a = {**device_headers, "X-Forwarded-For": "203.0.113.20"}
    ip_b = {**device_headers, "X-Forwarded-For": "203.0.113.21"}

    # 2 lượt ghi đầu tiên trên IP A qua được ngưỡng 2 lượt/phút
    create_res = client.post(
        "/api/cases",
        headers=ip_a,
        json={"title": "Hồ sơ test write limit", "channel": "zalo"},
    )
    assert create_res.status_code == 201
    case_id = create_res.json()["id"]

    share_res = client.post(f"/api/cases/{case_id}/share", headers=ip_a)
    assert share_res.status_code == 201

    # Vượt ngưỡng: cả tạo hồ sơ và tạo link chia sẻ đều trả 429 RATE_LIMITED dù giả mạo đầu X-Forwarded-For
    blocked_create = client.post(
        "/api/cases",
        headers={**device_headers, "X-Forwarded-For": "198.51.100.1, 203.0.113.20"},
        json={"title": "Spam tạo hồ sơ", "channel": "zalo"},
    )
    assert blocked_create.status_code == 429
    assert blocked_create.json() == {
        "error": {
            "code": "RATE_LIMITED",
            "message": "Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.",
        }
    }

    blocked_share = client.post(
        f"/api/cases/{case_id}/share",
        headers={**device_headers, "X-Forwarded-For": "198.51.100.2, 203.0.113.20"},
    )
    assert blocked_share.status_code == 429
    assert blocked_share.json()["error"]["code"] == "RATE_LIMITED"

    # IP khác không bị ảnh hưởng
    other_create = client.post(
        "/api/cases",
        headers=ip_b,
        json={"title": "Hồ sơ từ IP khác", "channel": "sms"},
    )
    assert other_create.status_code == 201
    other_share = client.post(
        f"/api/cases/{other_create.json()['id']}/share",
        headers=ip_b,
    )
    assert other_share.status_code == 201

    # Endpoint đọc và endpoint AI vẫn hoạt động độc lập với write_rate_limiter
    assert client.get(f"/api/cases/{case_id}", headers=ip_a).status_code == 200
    assert (
        client.post(
            f"/api/cases/{case_id}/evidence",
            headers=ip_a,
            data={"kind": "text", "content": "Bằng chứng vẫn gửi được"},
        ).status_code
        == 200
    )


def test_backend_source_has_no_print_or_secret_literals() -> None:
    app_dir = Path(__file__).resolve().parent.parent / "app"
    secret_pattern = re.compile(
        r"(?:sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,})"
    )

    for py_file in sorted(app_dir.rglob("*.py")):
        source = py_file.read_text(encoding="utf-8")
        assert not secret_pattern.search(source), f"Phát hiện chuỗi nghi secret trong {py_file}"

        tree = ast.parse(source, filename=str(py_file))
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                assert node.func.id != "print", f"Không được dùng print() trong {py_file}"

