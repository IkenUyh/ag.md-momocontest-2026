"""Kiểm thử Checkpoint 3: draft_report, giờ vàng, link chia sẻ 7 ngày, ops và hàm che dữ liệu."""

from __future__ import annotations

import json
import logging
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze, llm as ai_llm
from app import config, db, main
from app.models import CaseModel, ShareModel
from app.services.masking import extract_domain, mask_account, mask_phone
from app.services.report import draft_report
from app.time_utils import now_vn, offset_days_iso


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_c3.db"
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
            llm_api_key="test-key",
            llm_base_url="https://llm.example",
            llm_model="test-model",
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


def test_masking_helpers_account_phone_and_domain() -> None:
    assert mask_account("0000 1111 2222") == "******2222"
    assert mask_account("0000 1111 2222 (Ngân hàng Giả Lập)") == "******2222"
    assert mask_account("12") == "******"

    assert mask_phone("0900 000 001") == "0900 *** 001"
    assert mask_phone("0900000001") == "0900 *** 001"
    assert mask_phone("+84 900 000 001") == "0900 *** 001"
    assert mask_phone("123") == "***"

    assert extract_domain("https://bocongan-xacminh.example/khai-bao?x=1") == "bocongan-xacminh.example"
    assert extract_domain("HTTP://TAICHINH-VIP.EXAMPLE:8080/moi") == "taichinh-vip.example"
    assert extract_domain("www.example.test/a/b") == "www.example.test"


def test_draft_report_scenario_customization_and_complaint_fields() -> None:
    police_case = {
        "id": "case-ca-01",
        "title": "Người tự xưng công an",
        "channel": "zalo",
        "risk_level": "danger",
        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.94},
        "current_step": {"index": 4, "total": 5, "name": "Yêu cầu cài app lạ"},
        "max_amount": 15_000_000,
        "evidence": [{"id": "ev-1"}],
        "timeline": [
            {
                "sender": "other",
                "text": "Cài app tại http://bocongan-xacminh.example/app.apk và chuyển 15.000.000đ",
                "sent_at": "2026-11-26T09:10:00+07:00",
                "step_index": 4,
                "flagged": True,
            }
        ],
        "analysis": {
            "entities": {
                "amounts": [15_000_000],
                "accounts": ["0000 1111 2222"],
                "phones": ["0900 000 001"],
                "links": ["http://bocongan-xacminh.example/app.apk"],
            },
            "flagged_sentences": [
                {"quote": "Cài app tại http://bocongan-xacminh.example/app.apk", "tactic": "Dụ cài app", "explanation": "Lừa đảo"}
            ],
            "link_checks": [{"url": "http://bocongan-xacminh.example/app.apk", "verdict": "dangerous", "reason": "APK"}],
        },
    }

    rep = draft_report(
        police_case,
        lost_amount=45_000_000,
        transferred_at="2026-11-26T10:00:00+07:00",
        use_ai=False,
    )
    assert len(rep.golden_hour_steps) >= 5
    assert [s.order for s in rep.golden_hour_steps] == list(range(1, len(rep.golden_hour_steps) + 1))
    assert "1900 0000" in (rep.golden_hour_steps[0].contact or "")
    # Bước ngắt mạng/gỡ app lạ phải được ưu tiên ngay bước 2 với kịch bản có nguy cơ cài app lạ
    assert "gỡ ứng dụng lạ" in rep.golden_hour_steps[1].title.lower()
    assert any("113" in (s.contact or "") for s in rep.golden_hour_steps)
    # Không hứa lấy lại tiền
    combined_steps = " ".join(f"{s.title} {s.detail}" for s in rep.golden_hour_steps).lower()
    assert "thu hồi tiền giúp" not in combined_steps or "không" in combined_steps

    assert "\n" in rep.complaint_text
    for placeholder in ("[Họ và tên]", "[Số CCCD]", "[Địa chỉ]"):
        assert placeholder in rep.complaint_text
    for expected_val in (
        "45.000.000đ",
        "10:00 ngày 26/11/2026",
        "Kênh liên lạc: Zalo",
        "(09:10 ngày 26/11/2026) Đối tượng",
        "0000 1111 2222",
        "0900 000 001",
        "http://bocongan-xacminh.example/app.apk",
    ):
        assert expected_val in rep.complaint_text

    assert "case-ca-01" in rep.ops_summary
    assert "0000 1111 2222" in rep.ops_summary
    assert "45.000.000đ" in rep.ops_summary

    # Kịch bản mượn tiền người quen ưu tiên bước gọi số cũ báo người quen
    friend_case = {
        "id": "case-friend-01",
        "title": "Nick bạn thân mượn tiền",
        "channel": "messenger",
        "risk_level": "danger",
        "scenario": {"id": "muon-tien-nguoi-quen", "name": "Mượn tiền bằng tài khoản người quen bị chiếm", "confidence": 0.9},
        "current_step": {"index": 3, "total": 5, "name": "Gửi số tài khoản lạ"},
        "evidence": [{"id": "ev-1"}],
        "analysis": {"entities": {"amounts": [], "accounts": ["0000 3333 4444"], "phones": [], "links": []}},
    }
    rep_friend = draft_report(friend_case, use_ai=False)
    assert "số cũ" in rep_friend.golden_hour_steps[1].title.lower()


def test_draft_report_ai_refinement_and_graceful_fallback(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c3-ai"}
    case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Test report AI", "channel": "zalo"},
    ).json()["id"]
    client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Công an yêu cầu chuyển 12.000.000đ vào 0000 1111 2222"},
    )

    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, use_mock_ai=False),
    )

    # 1. AI trả về hợp lệ -> gọi tối đa 1 lần (timeout=25), ghép narrative & ops_summary
    call_records: list[float] = []

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 25):
        call_records.append(timeout)
        return (
            json.dumps(
                {
                    "narrative": "Ngày 26/11/2026, đối tượng tự xưng công an yêu cầu chuyển 12.000.000đ vào 0000 1111 2222.",
                    "ops_summary": f"Hồ sơ {case_id}, giả danh công an, TK 0000 1111 2222, 12.000.000đ.",
                },
                ensure_ascii=False,
            ),
            {"total_tokens": 50},
            0.3,
        )

    monkeypatch.setattr(ai_llm, "chat", fake_chat)
    res_ok = client.post(
        f"/api/cases/{case_id}/report",
        headers=headers,
        json={"lost_amount": 12_000_000},
    )
    assert res_ok.status_code == 200
    assert call_records == [25.0]
    body_ok = res_ok.json()
    assert "Ngày 26/11/2026, đối tượng tự xưng công an" in body_ok["complaint_text"]
    assert "[Họ và tên]" in body_ok["complaint_text"]
    assert body_ok["ops_summary"].startswith(f"Hồ sơ {case_id}")
    assert body_ok["fallback"] is False

    # 2. AI quá giờ (AITimeout) hoặc lỗi (AIError) -> tự động fallback mẫu cố định, vẫn trả HTTP 200
    def fail_timeout(*_args: Any, **_kwargs: Any):
        raise ai_analyze.AITimeout("AI timeout TIN_NHAN_BI_MAT")

    monkeypatch.setattr(ai_llm, "chat", fail_timeout)
    with caplog.at_level(logging.WARNING, logger="backend"):
        res_fallback = client.post(f"/api/cases/{case_id}/report", headers=headers, json={})
    assert res_fallback.status_code == 200
    body_fb = res_fallback.json()
    assert body_fb["fallback"] is True
    assert "ĐƠN TỐ GIÁC TỘI PHẠM" in body_fb["complaint_text"]
    assert len(body_fb["golden_hour_steps"]) >= 4
    assert "checkpoint=cp3" in caplog.text
    assert "type=template" in caplog.text
    assert "TIN_NHAN_BI_MAT" not in caplog.text

    caplog.clear()
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(ai_analyze.AIError("AI down TIN_NHAN_BI_MAT_2")),
    )
    with caplog.at_level(logging.WARNING, logger="backend"):
        res_err_fb = client.post(f"/api/cases/{case_id}/report", headers=headers, json={})
    assert res_err_fb.status_code == 200
    assert res_err_fb.json()["fallback"] is True
    assert "checkpoint=cp3" in caplog.text
    assert "TIN_NHAN_BI_MAT_2" not in caplog.text


def test_report_allows_checkpoint2_case_without_evidence_and_rejects_empty_case(env_setup) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-c3-cp2"}

    # 1. Hồ sơ trống chưa có bằng chứng và chưa có scenario -> 422 CASE_EMPTY
    empty_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Hồ sơ trống", "channel": "sms"},
    ).json()["id"]
    res_empty = client.post(f"/api/cases/{empty_id}/report", headers=headers, json={})
    assert res_empty.status_code == 422
    assert res_empty.json()["error"]["code"] == "CASE_EMPTY"

    # 2. Hồ sơ tự mở từ Checkpoint 2 (chưa có bằng chứng nhưng có scenario) -> lập báo cáo được
    with session_local() as session:
        cp2_case = CaseModel(
            id="case-from-cp2",
            device_id="dev-c3-cp2",
            title="Chuyển tiền cho TRAN VAN GIA",
            channel="other",
            created_at="2026-11-26T10:00:00+07:00",
            updated_at="2026-11-26T10:05:00+07:00",
            risk_level="danger",
            scenario_json=json.dumps(
                {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.64},
                ensure_ascii=False,
            ),
            current_step_json=None,
            analysis_json=None,
            max_amount=10_000_000,
            reported=False,
            is_demo=False,
        )
        session.add(cp2_case)
        session.commit()

    res_cp2 = client.post(
        "/api/cases/case-from-cp2/report",
        headers=headers,
        json={"lost_amount": 25_000_000},
    )
    assert res_cp2.status_code == 200
    assert "25.000.000đ" in res_cp2.json()["ops_summary"]

    with session_local() as session:
        refreshed = session.get(CaseModel, "case-from-cp2")
        assert refreshed is not None
        assert refreshed.reported is True
        assert refreshed.max_amount == 25_000_000


def test_share_relative_and_absolute_url_expiry_410_and_privacy(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-c3-share"}
    case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Hồ sơ chia sẻ", "channel": "zalo"},
    ).json()["id"]
    client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={
            "kind": "text",
            "content": "Công an dọa phải giữ bí mật tuyệt đối, không được kể với người nhà.",
        },
    )

    # 1. Chưa đặt FRONTEND_URL -> trả đường dẫn tương đối /share/{token}
    res_rel = client.post(f"/api/cases/{case_id}/share", headers=headers)
    assert res_rel.status_code == 201
    rel_data = res_rel.json()
    assert len(rel_data["token"]) >= 16
    assert rel_data["url"] == f"/share/{rel_data['token']}"
    assert rel_data["expires_at"].endswith("+07:00")

    # 2. Đã đặt FRONTEND_URL -> ghép domain FE
    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, frontend_url="https://vi-an-tam.example/"),
    )
    res_abs = client.post(f"/api/cases/{case_id}/share", headers=headers)
    assert res_abs.status_code == 201
    abs_data = res_abs.json()
    assert abs_data["url"] == f"https://vi-an-tam.example/share/{abs_data['token']}"

    # 3. Đọc link không cần X-Device-Id, không trả trường ảnh/entities/tài khoản/SĐT
    public_get = client.get(f"/api/share/{rel_data['token']}")
    assert public_get.status_code == 200
    summary = public_get.json()
    assert set(summary.keys()) == {
        "title",
        "created_at",
        "expires_at",
        "risk_level",
        "scenario",
        "current_step",
        "flagged_sentences",
        "advice",
        "is_demo",
    }
    assert summary["is_demo"] is False
    for forbidden_key in ("evidence", "entities", "preview", "accounts", "phones", "timeline"):
        assert forbidden_key not in summary
    raw_json = json.dumps(summary, ensure_ascii=False)
    assert "/api/uploads/" not in raw_json

    demo_share_res = client.get("/api/share/demo-share-cong-an")
    assert demo_share_res.status_code == 200
    assert demo_share_res.json()["is_demo"] is True

    # 4. Hết hạn sau 7 ngày -> 410 SHARE_EXPIRED; sai mã -> 404 SHARE_NOT_FOUND
    with session_local() as session:
        session.add(
            ShareModel(
                token="expired-token-1234567890",
                case_id=case_id,
                created_at=offset_days_iso(-8, base=now_vn()),
                expires_at=offset_days_iso(-1, base=now_vn()),
            )
        )
        session.commit()

    exp_res = client.get("/api/share/expired-token-1234567890")
    assert exp_res.status_code == 410
    assert exp_res.json()["error"]["code"] == "SHARE_EXPIRED"

    missing_res = client.get("/api/share/sai-token-1234567890")
    assert missing_res.status_code == 404
    assert missing_res.json()["error"]["code"] == "SHARE_NOT_FOUND"


def test_ops_cases_filtering_sorting_and_masking(env_setup) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c3-ops"}

    # Tạo 1 hồ sơ safe (không được xuất hiện ở /api/ops/cases)
    safe_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Tin nhắn gia đình", "channel": "sms"},
    ).json()["id"]
    client.post(
        f"/api/cases/{safe_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Chiều nay về ăn cơm nhé"},
    )

    # Tạo 1 hồ sơ danger có SĐT +84, STK, link, và gọi report
    danger_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Tiêu đề nhạy cảm không được lộ ra ops", "channel": "zalo"},
    ).json()["id"]
    client.post(
        f"/api/cases/{danger_id}/evidence",
        headers=headers,
        data={
            "kind": "text",
            "content": (
                "Công an yêu cầu chuyển 20.000.000đ vào 0000 1111 2222 "
                "theo https://bocongan-xacminh.example/khai-bao hoặc gọi +84 900 000 008"
            ),
        },
    )
    client.post(
        f"/api/cases/{danger_id}/report",
        headers=headers,
        json={"lost_amount": 35_000_000},
    )

    ops_res = client.get("/api/ops/cases")
    assert ops_res.status_code == 200
    items = ops_res.json()["items"]
    ids = [item["id"] for item in items]
    assert safe_id not in ids
    assert danger_id in ids
    assert [item["updated_at"] for item in items] == sorted(
        [item["updated_at"] for item in items], reverse=True
    )

    target = next(item for item in items if item["id"] == danger_id)
    assert target["risk_level"] == "danger"
    assert target["reported"] is True
    assert target["is_demo"] is False
    assert target["max_amount"] == 35_000_000
    assert target["masked_accounts"] == ["******2222"]
    assert target["masked_phones"] == ["0900 *** 008"]
    assert target["link_domains"] == ["bocongan-xacminh.example"]
    assert "title" not in target
    assert "messages" not in target

    demo_target = next(item for item in items if item["id"] == "demo-cong-an")
    assert demo_target["is_demo"] is True
