"""Kiểm thử tầng luật cứng kiểm tra link độc hại và kích hoạt hỏi chuyện chuyển tiền."""

from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import replace
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze
from app import config, db, main
from app.models import CaseModel, TransferModel
from app.rules_loader import load_rules_config, normalize_account, normalize_vietnamese
from app.services.link_rules import (
    apply_link_checks_to_analysis,
    check_links,
    evaluate_url_local,
    extract_urls,
)
from app.services.transfer_rules import evaluate_transfer_rules


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_rules.db"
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
            use_mock_ai=False,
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


def test_local_link_rules_apk_ip_impersonation_shortener_and_official() -> None:
    cfg = load_rules_config()

    # 1. File cài đặt .apk -> dangerous
    for url in (
        "https://tai-app.example/vneid.apk",
        "https://tai-app.example/download?file=app.apk",
    ):
        res = evaluate_url_local(url, rules_cfg=cfg)
        assert res["verdict"] == "dangerous"

    # 2. Địa chỉ IP trần IPv4 và IPv6 -> dangerous
    assert evaluate_url_local("http://192.168.1.50/xac-minh", rules_cfg=cfg)["verdict"] == "dangerous"
    assert evaluate_url_local("http://[2001:db8::1]/login", rules_cfg=cfg)["verdict"] == "dangerous"

    # 3. Tên miền nhái cơ quan nhà nước, ngân hàng, ví -> dangerous
    for fake_url in (
        "http://bocongan-xacminh.example/khai-bao",
        "https://bo-cong-an.test/ho-so",
        "https://vneid-capnhat.example",
        "https://vietcombank-login.example",
        "https://momo-hoantien.example",
        "https://vcb-xacminh.example",
    ):
        assert evaluate_url_local(fake_url, rules_cfg=cfg)["verdict"] == "dangerous"

    # 4. Tên miền chính thức -> safe, không báo nhầm
    for official_url in (
        "https://dichvucong.gov.vn/p/home",
        "https://bocongan.gov.vn",
        "https://momo.vn",
        "https://www.vietcombank.com.vn",
    ):
        assert evaluate_url_local(official_url, rules_cfg=cfg)["verdict"] == "safe"

    # 5. Link rút gọn -> suspicious
    for short_url in (
        "https://bit.ly/3abc",
        "https://tinyurl.com/xyz",
        "https://s.id/demo",
    ):
        assert evaluate_url_local(short_url, rules_cfg=cfg)["verdict"] == "suspicious"

    # 6. Tên miền lạ không khớp mẫu -> unknown
    assert evaluate_url_local("https://example-news.example/bai-viet", rules_cfg=cfg)["verdict"] == "unknown"

    # 7. Trích URL từ text và QR
    extracted = extract_urls(
        "Mở http://bit.ly/3abc, hoặc https://tai-app.example/app.apk.",
        kind="text",
        existing_links=["https://momo.vn"],
    )
    assert extracted == [
        "http://bit.ly/3abc",
        "https://tai-app.example/app.apk",
        "https://momo.vn",
    ]
    assert extract_urls("0002010102113857", kind="qr") == []


def test_google_safe_browsing_match_fallback_and_privacy(
    caplog: pytest.LogCaptureFixture,
) -> None:
    secret_key = "fake-gsb-secret-key-999"
    target_url = "https://trangla.example/login"

    # 1. Phản hồi Safe Browsing có cảnh báo -> nâng từ unknown lên dangerous
    def match_handler(request: httpx.Request) -> httpx.Response:
        assert request.url.params.get("key") == secret_key
        body = json.loads(request.content.decode("utf-8"))
        assert body["threatInfo"]["threatEntries"] == [{"url": target_url}]
        return httpx.Response(
            200,
            json={
                "matches": [
                    {
                        "threatType": "SOCIAL_ENGINEERING",
                        "threat": {"url": target_url},
                    }
                ]
            },
        )

    async def _run_match():
        async with httpx.AsyncClient(transport=httpx.MockTransport(match_handler)) as client:
            return await check_links([target_url], api_key=secret_key, http_client=client)

    matched = asyncio.run(_run_match())
    assert len(matched) == 1
    assert matched[0]["url"] == target_url
    assert matched[0]["verdict"] == "dangerous"

    # 2. Không có API key -> bỏ qua gọi mạng, giữ kết quả cục bộ
    def fail_if_called(_request: httpx.Request) -> httpx.Response:
        raise AssertionError("Không được gọi Safe Browsing khi chưa đặt API key")

    async def _run_no_key():
        async with httpx.AsyncClient(transport=httpx.MockTransport(fail_if_called)) as client:
            return await check_links(["https://bit.ly/demo"], api_key="", http_client=client)

    no_key_res = asyncio.run(_run_no_key())
    assert no_key_res[0]["verdict"] == "suspicious"

    # 3. API lỗi 500 hoặc timeout -> giữ kết quả cục bộ và không log key/URL
    def error_500_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": "server"})

    def timeout_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timeout")

    async def _run_errors():
        async with httpx.AsyncClient(transport=httpx.MockTransport(error_500_handler)) as c1:
            r1 = await check_links(["https://bit.ly/err500"], api_key=secret_key, http_client=c1)
        async with httpx.AsyncClient(transport=httpx.MockTransport(timeout_handler)) as c2:
            r2 = await check_links([target_url], api_key=secret_key, http_client=c2)
        return r1, r2

    with caplog.at_level(logging.INFO, logger="backend"):
        r_500, r_to = asyncio.run(_run_errors())

    assert r_500[0]["verdict"] == "suspicious"
    assert r_to[0]["verdict"] == "unknown"
    assert secret_key not in caplog.text
    assert target_url not in caplog.text


def test_apply_link_checks_merges_severity_and_escalates_risk(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    # 1. Nâng suspicious -> check và dangerous -> danger ở helper
    base_analysis = {
        "messages": [{"sender": "other", "text": "Bấm http://bit.ly/abc", "step_index": None, "sent_at": None}],
        "entities": {"amounts": [], "accounts": [], "links": ["http://bit.ly/abc"], "phones": []},
        "scenario": None,
        "current_step": None,
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": "safe",
        "advice": [],
        "verification_question": None,
        "link_checks": [{"url": "http://bit.ly/abc", "verdict": "unknown", "reason": "AI chưa rõ"}],
    }
    suspicious_merged = apply_link_checks_to_analysis(
        base_analysis,
        [{"url": "http://bit.ly/abc", "verdict": "suspicious", "reason": "Link rút gọn."}],
    )
    assert suspicious_merged["risk_level"] == "check"
    assert suspicious_merged["link_checks"][0]["verdict"] == "suspicious"
    assert len(suspicious_merged["advice"]) >= 1

    danger_merged = apply_link_checks_to_analysis(
        base_analysis,
        [{"url": "https://fake.example/vneid.apk", "verdict": "dangerous", "reason": "File APK lạ."}],
        extracted_urls=["https://fake.example/vneid.apk"],
    )
    assert danger_merged["risk_level"] == "danger"
    assert "https://fake.example/vneid.apk" in danger_merged["entities"]["links"]

    # 2. Qua endpoint POST /api/cases/{id}/evidence khi AI trả safe nhưng có link .apk
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-link-hard-rule"}
    case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Test link APK", "channel": "zalo"},
    ).json()["id"]

    monkeypatch.setattr(
        ai_analyze,
        "analyze_evidence",
        lambda **_kwargs: {
            "messages": [{"sender": "other", "text": "Cài app này đi anh", "step_index": None, "sent_at": None}],
            "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
            "scenario": None,
            "current_step": None,
            "next_step_prediction": None,
            "flagged_sentences": [],
            "risk_level": "safe",
            "advice": [],
            "verification_question": None,
            "link_checks": [],
        },
    )

    ev_res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Cài app tại https://bocongan-fake.example/vneid.apk nhé"},
    )
    assert ev_res.status_code == 200
    data = ev_res.json()
    assert data["evidence"]["analysis"]["risk_level"] == "danger"
    assert data["case"]["risk_level"] == "danger"
    assert data["evidence"]["analysis"]["link_checks"][0]["verdict"] == "dangerous"


def test_evaluate_transfer_rules_all_four_conditions_and_trusted_pass(env_setup) -> None:
    _client, session_local = env_setup
    assert normalize_vietnamese("Chuyển tiền ĐÓNG THUẾ xác minh") == "chuyen tien dong thue xac minh"
    assert normalize_account("0900-000.002 ") == "0900000002"

    with session_local() as session:
        # 0. Giao dịch nhỏ tới tài khoản quen mẫu (0900 000 002), nội dung sạch, không có case -> pass
        should_ask, reasons = evaluate_transfer_rules(
            amount=150_000,
            recipient_account="0900 000 002",
            note="Tien com trua",
            device_id="dev-rule-1",
            db=session,
        )
        assert should_ask is False
        assert reasons == []

        # 1. Kích hoạt điều kiện số tiền >= 5.000.000đ
        ask_amt, reasons_amt = evaluate_transfer_rules(
            amount=5_000_000,
            recipient_account="0900 000 002",
            note="Gui tien nha",
            device_id="dev-rule-1",
            db=session,
        )
        assert ask_amt is True
        assert len(reasons_amt) == 1
        assert "5.000.000đ" in reasons_amt[0]

        # 2. Kích hoạt điều kiện tài khoản nhận mới trên thiết bị này
        ask_new_acc, reasons_new_acc = evaluate_transfer_rules(
            amount=200_000,
            recipient_account="0000 9999 8888",
            note="Mua rau",
            device_id="dev-rule-1",
            db=session,
        )
        assert ask_new_acc is True
        assert len(reasons_new_acc) == 1

        # Sau khi dev-rule-1 đã có 1 giao dịch thành công tới tài khoản đó -> đi thẳng
        session.add(
            TransferModel(
                id="tr-prev-pass",
                device_id="dev-rule-1",
                case_id=None,
                amount=100_000,
                recipient_name="Quen",
                recipient_account="0000 9999 8888",
                note="Cafe",
                status="pass",
                verdict_json=None,
                created_at="2026-11-25T10:00:00+07:00",
            )
        )
        session.commit()

        ask_repeat, reasons_repeat = evaluate_transfer_rules(
            amount=200_000,
            recipient_account="000099998888",
            note="Mua rau",
            device_id="dev-rule-1",
            db=session,
        )
        assert ask_repeat is False
        assert reasons_repeat == []

        # Nhưng với thiết bị khác (dev-rule-2) vẫn bị hỏi
        ask_other_dev, _ = evaluate_transfer_rules(
            amount=200_000,
            recipient_account="0000 9999 8888",
            note="Mua rau",
            device_id="dev-rule-2",
            db=session,
        )
        assert ask_other_dev is True

        # 3. Kích hoạt điều kiện từ khóa đáng ngờ (có dấu hoặc không dấu)
        for kw_note in ("Chuyển tiền xác minh hồ sơ", "DONG THUE nhan thuong", "Phí mở khóa ví"):
            ask_kw, reasons_kw = evaluate_transfer_rules(
                amount=200_000,
                recipient_account="0900 000 002",
                note=kw_note,
                device_id="dev-rule-1",
                db=session,
            )
            assert ask_kw is True
            assert len(reasons_kw) == 1

        # 4. Kích hoạt điều kiện hồ sơ nghi vấn check hoặc danger
        safe_case = CaseModel(
            id="case-safe-1",
            device_id="dev-rule-1",
            title="Hồ sơ an toàn",
            channel="sms",
            created_at="2026-11-25T10:00:00+07:00",
            updated_at="2026-11-25T10:00:00+07:00",
            risk_level="safe",
            reported=False,
            is_demo=False,
        )
        check_case = CaseModel(
            id="case-check-1",
            device_id="dev-rule-1",
            title="Hồ sơ cần kiểm tra",
            channel="zalo",
            created_at="2026-11-25T10:00:00+07:00",
            updated_at="2026-11-25T10:00:00+07:00",
            risk_level="check",
            reported=False,
            is_demo=False,
        )
        session.add_all([safe_case, check_case])
        session.commit()

        ask_safe_case, _ = evaluate_transfer_rules(
            amount=100_000,
            recipient_account="0900 000 002",
            note="Cafe",
            device_id="dev-rule-1",
            case_id="case-safe-1",
            db=session,
        )
        assert ask_safe_case is False

        ask_check_case, reasons_case = evaluate_transfer_rules(
            amount=100_000,
            recipient_account="0900 000 002",
            note="Cafe",
            device_id="dev-rule-1",
            case_id="case-check-1",
            db=session,
        )
        assert ask_check_case is True
        assert len(reasons_case) == 1


def test_transfers_check_endpoint_uses_hard_rules(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-transfer-endpoint"}

    # Giao dịch quen đi thẳng ngay cả khi USE_MOCK_AI=false
    pass_res = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 150_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "Tien hang",
        },
    )
    assert pass_res.status_code == 200
    assert pass_res.json()["status"] == "pass"

    # Giao dịch nhỏ tới tài khoản quen nhưng có từ khóa đáng ngờ -> kích hoạt hỏi (với USE_MOCK_AI=true)
    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, use_mock_ai=True),
    )
    ask_res = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 100_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "chuyển tiền xác minh hồ sơ",
        },
    )
    assert ask_res.status_code == 200
    assert ask_res.json()["status"] == "question"
    assert ask_res.json()["question_number"] == 1
