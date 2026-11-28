"""Kiểm thử endpoint công khai GET /api/lookup?q=... và chống lộ dữ liệu nhạy cảm."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.models import CaseEntityModel, CaseModel


@pytest.fixture()
def lookup_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_lookup.db"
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
            frontend_url="http://localhost:5173",
            google_safe_browsing_api_key="",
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

    try:
        with TestClient(main.app) as test_client:
            yield test_client, test_session_local
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def _seed_case_with_entity(
    session,
    *,
    case_id: str,
    device_id: str,
    title: str,
    risk_level: str,
    updated_at: str,
    entity_kind: str,
    value_norm: str,
    scenario: dict | None = None,
    current_step: dict | None = None,
    is_demo: bool = False,
    secret_text: str = "Nội dung chat bí mật không được lộ",
) -> None:
    session.add(
        CaseModel(
            id=case_id,
            device_id=device_id,
            title=title,
            channel="zalo",
            created_at="2026-11-25T09:00:00+07:00",
            updated_at=updated_at,
            risk_level=risk_level,
            scenario_json=json.dumps(scenario, ensure_ascii=False) if scenario else None,
            current_step_json=json.dumps(current_step, ensure_ascii=False) if current_step else None,
            analysis_json=json.dumps(
                {
                    "messages": [{"sender": "other", "text": secret_text}],
                    "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
                    "risk_level": risk_level,
                },
                ensure_ascii=False,
            ),
            reported=False,
            is_demo=is_demo,
        )
    )
    session.add(
        CaseEntityModel(
            id=f"ent-{case_id}-{entity_kind}",
            case_id=case_id,
            evidence_id=None,
            kind=entity_kind,
            value_norm=value_norm,
            first_seen_at=updated_at,
        )
    )


def test_lookup_detects_phone_account_and_link_and_excludes_demo(lookup_env) -> None:
    client, _session_local = lookup_env

    # 1. SĐT xuất hiện trong dữ liệu demo (0900 000 001) không được tính vào seen_in_cases
    for query in ("0900 000 001", "0900.000.001", "+84 900 000 001"):
        res = client.get("/api/lookup", params={"q": query})
        assert res.status_code == 200
        body = res.json()
        assert body["kind"] == "phone"
        assert body["normalized"] == "0900 *** 001"
        assert body["seen_in_cases"] == 0
        assert body["risk_level"] == "safe"
        assert body["scenarios"] == []
        assert body["last_seen_at"] is None
        assert body["link_check"] is None

    # 2. Số tài khoản demo 0000 1111 2222 cũng không tính hồ sơ demo
    acc_res = client.get("/api/lookup", params={"q": "0000 1111 2222"})
    assert acc_res.status_code == 200
    acc_body = acc_res.json()
    assert acc_body["kind"] == "account"
    assert acc_body["normalized"] == "******2222"
    assert acc_body["seen_in_cases"] == 0
    assert acc_body["scenarios"] == []
    assert acc_body["last_seen_at"] is None
    assert acc_body["link_check"] is None

    # 3. Link đầy đủ và tên miền trần -> chỉ trả tên miền ở normalized
    for link_q in ("https://www.trang-la.example/login?token=secret123", "trang-la.example"):
        link_res = client.get("/api/lookup", params={"q": link_q})
        assert link_res.status_code == 200
        link_body = link_res.json()
        assert link_body["kind"] == "link"
        assert link_body["normalized"] == "trang-la.example"
        assert link_body["seen_in_cases"] == 0
        assert link_body["link_check"] is not None
        assert link_body["link_check"]["verdict"] == "unknown"
        assert link_body["link_check"]["source"] == "local_rules"
        assert link_body["link_check"]["threat_type"] is None


def test_lookup_seen_in_two_risky_cases_without_leaking_private_data(lookup_env) -> None:
    client, session_local = lookup_env
    secret_device_a = "device-bi-mat-aaa"
    secret_device_b = "device-bi-mat-bbb"
    secret_title_a = "Tiêu đề nhạy cảm của người A"
    secret_title_b = "Tiêu đề nhạy cảm của người B"
    secret_chat = "Đoạn chat riêng tư tuyệt đối không lộ"

    with session_local() as session:
        _seed_case_with_entity(
            session,
            case_id="case-lookup-1",
            device_id=secret_device_a,
            title=secret_title_a,
            risk_level="check",
            updated_at="2026-11-26T10:15:00+07:00",
            entity_kind="account",
            value_norm="000088887777",
            scenario={"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
            current_step={"index": 2, "total": 5, "name": "Báo nạn nhân dính vụ án"},
            secret_text=secret_chat,
        )
        _seed_case_with_entity(
            session,
            case_id="case-lookup-2",
            device_id=secret_device_b,
            title=secret_title_b,
            risk_level="danger",
            updated_at="2026-11-27T18:30:00+07:00",
            entity_kind="account",
            value_norm="000088887777",
            scenario={"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.95},
            current_step={"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"},
            secret_text=secret_chat,
        )
        # Hồ sơ mức safe và hồ sơ demo dùng chung số tài khoản không được cộng vào seen_in_cases
        _seed_case_with_entity(
            session,
            case_id="case-lookup-safe",
            device_id="device-safe",
            title="Hồ sơ an toàn",
            risk_level="safe",
            updated_at="2026-11-28T08:00:00+07:00",
            entity_kind="account",
            value_norm="000088887777",
        )
        _seed_case_with_entity(
            session,
            case_id="case-lookup-demo",
            device_id="device-demo",
            title="Hồ sơ demo",
            risk_level="danger",
            updated_at="2026-11-28T09:00:00+07:00",
            entity_kind="account",
            value_norm="000088887777",
            is_demo=True,
        )
        session.commit()

    res = client.get("/api/lookup", params={"q": "0000 8888 7777"})
    assert res.status_code == 200
    body = res.json()

    assert body["kind"] == "account"
    assert body["normalized"] == "******7777"
    assert body["seen_in_cases"] == 2
    assert body["risk_level"] == "danger"
    assert body["last_seen_at"] == "2026-11-27T18:30:00+07:00"
    assert len(body["scenarios"]) == 1
    assert body["scenarios"][0]["id"] == "gia-danh-cong-an"
    assert body["scenarios"][0]["count"] == 2
    assert body["scenarios"][0]["furthest_step"]["index"] == 4

    raw_text = res.text
    for forbidden in (
        "000088887777",
        "0000 8888 7777",
        "case-lookup-1",
        "case-lookup-2",
        secret_device_a,
        secret_device_b,
        secret_title_a,
        secret_title_b,
        secret_chat,
    ):
        assert forbidden not in raw_text


def test_lookup_malicious_link_from_safe_browsing_and_local_rules(
    lookup_env, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = lookup_env
    target_url = "http://malware.testing.google.test/testing/malware/"

    async def _fake_gsb(urls: list[str], **_kwargs):
        return {
            url: {
                "url": url,
                "verdict": "dangerous",
                "reason": "Google Safe Browsing cảnh báo đường link này có dấu hiệu lừa đảo hoặc mã độc.",
                "source": "google_safe_browsing",
                "threat_type": "MALWARE",
            }
            for url in urls
        }

    monkeypatch.setattr("app.services.link_rules.check_google_safe_browsing", _fake_gsb)

    res = client.get("/api/lookup", params={"q": target_url})
    assert res.status_code == 200
    body = res.json()
    assert body["kind"] == "link"
    assert body["normalized"] == "malware.testing.google.test"
    assert body["risk_level"] == "danger"
    assert body["link_check"] == {
        "url": target_url,
        "verdict": "dangerous",
        "reason": "Google Safe Browsing cảnh báo đường link này có dấu hiệu lừa đảo hoặc mã độc.",
        "source": "google_safe_browsing",
        "threat_type": "MALWARE",
    }

    # Không có match từ GSB -> quay về luật cục bộ (.apk và link rút gọn)
    async def _empty_gsb(_urls: list[str], **_kwargs):
        return {}

    monkeypatch.setattr("app.services.link_rules.check_google_safe_browsing", _empty_gsb)

    apk_res = client.get("/api/lookup", params={"q": "https://tai-app.example/vneid.apk"})
    assert apk_res.status_code == 200
    apk_body = apk_res.json()
    assert apk_body["risk_level"] == "danger"
    assert apk_body["link_check"]["verdict"] == "dangerous"
    assert apk_body["link_check"]["source"] == "local_rules"
    assert apk_body["link_check"]["threat_type"] == "APK_MALWARE"

    short_res = client.get("/api/lookup", params={"q": "bit.ly/3abc"})
    assert short_res.status_code == 200
    short_body = short_res.json()
    assert short_body["risk_level"] == "check"
    assert short_body["link_check"]["verdict"] == "suspicious"
    assert short_body["link_check"]["source"] == "local_rules"
    assert short_body["link_check"]["threat_type"] == "URL_SHORTENER"


def test_lookup_invalid_input_returns_422(lookup_env) -> None:
    client, _session_local = lookup_env

    for bad in ("", "   ", "abc", "123", "ftp://example.com/file", "xin chao moi nguoi"):
        res = client.get("/api/lookup", params={"q": bad})
        assert res.status_code == 422
        body = res.json()
        assert body["error"]["code"] == "VALIDATION_ERROR"
        assert isinstance(body["error"]["message"], str) and body["error"]["message"].strip()


def test_lookup_rate_limit_returns_429(
    lookup_env, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = lookup_env

    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, rate_limit_lookup_per_minute=2, rate_limit_window_seconds=60),
    )

    assert client.get("/api/lookup", params={"q": "0900 000 111"}).status_code == 200
    assert client.get("/api/lookup", params={"q": "0900 000 222"}).status_code == 200
    blocked = client.get("/api/lookup", params={"q": "0900 000 333"})
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMITED"
