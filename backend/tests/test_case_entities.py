"""Kiểm thử bảng case_entities: chuẩn hóa thực thể, cascade, đếm seen_in_cases ở CP2 & /ops, và backfill."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze
from ai import llm as ai_llm
from app import config, db, main
from app.backfill_entities import backfill_case_entities
from app.models import CaseEntityModel, CaseModel, EvidenceModel, TransferModel
from app.services.entities import (
    normalize_account_entity,
    normalize_domain_entity,
    normalize_phone_entity,
)


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_entities.db"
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


def _mock_ai_evidence(
    *,
    risk_level: str,
    accounts: list[str] | None = None,
    phones: list[str] | None = None,
    links: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "messages": [{"sender": "other", "text": "Noi dung kiem thu", "step_index": 2, "sent_at": None}],
        "entities": {
            "amounts": [10_000_000] if risk_level != "safe" else [],
            "accounts": accounts or [],
            "links": links or [],
            "phones": phones or [],
        },
        "scenario": (
            {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9}
            if risk_level != "safe"
            else None
        ),
        "current_step": (
            {"index": 2, "total": 5, "name": "Kết bạn, gửi giấy tờ giả"}
            if risk_level != "safe"
            else None
        ),
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": risk_level,
        "advice": [],
        "verification_question": None,
        "link_checks": [],
    }


def test_entity_normalizers() -> None:
    assert normalize_account_entity("0000 1111 2222") == "000011112222"
    assert normalize_account_entity("0000-1111.2222_33") == "00001111222233"
    assert normalize_account_entity("0000 1111 2222 (Ngân hàng Giả Lập)") == "000011112222"
    assert normalize_account_entity("  ") == ""
    assert normalize_account_entity("abc") == ""

    assert normalize_phone_entity("0900 000 001") == "0900000001"
    assert normalize_phone_entity("0900-000.001") == "0900000001"
    assert normalize_phone_entity("+84 900 000 008") == "0900000008"
    assert normalize_phone_entity("84900000008") == "0900000008"
    assert normalize_phone_entity("+84 (0) 900 000 008") == "0900000008"
    assert normalize_phone_entity("0084 900 000 008") == "0900000008"
    assert normalize_phone_entity("(028) 3823 4567") == "02838234567"
    assert normalize_phone_entity("113") == ""
    assert normalize_phone_entity("khong-co-so") == ""

    assert normalize_domain_entity("https://WWW.TaiChinh-VIP.Example:8443/moi?a=1") == "taichinh-vip.example"
    assert normalize_domain_entity("www.bocongan-xacminh.example/khai-bao") == "bocongan-xacminh.example"
    assert normalize_domain_entity("http://sub.domain.example.") == "sub.domain.example"
    assert normalize_domain_entity("www.example") == "www.example"
    assert normalize_domain_entity("") == ""
    assert normalize_domain_entity("localhost") == ""


def test_evidence_records_entities_dedupes_and_cascades_on_case_delete(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-ent-cascade"}
    case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Hồ sơ kiểm tra thực thể", "channel": "zalo"},
    ).json()["id"]

    payloads = [
        _mock_ai_evidence(
            risk_level="danger",
            accounts=["1111 2222 3333 (Ngân hàng Giả)"],
            phones=["+84 911 222 333"],
            links=["https://WWW.LuaDao-Test.example/login"],
        ),
        _mock_ai_evidence(
            risk_level="danger",
            accounts=["1111-2222-3333"],
            phones=["0911.222.333"],
            links=["http://luadao-test.example/step2"],
        ),
    ]
    calls = 0

    def fake_chat(*_args: Any, **_kwargs: Any):
        nonlocal calls
        out = payloads[calls]
        calls += 1
        return json.dumps(out, ensure_ascii=False), {"total_tokens": 20}, 0.1

    monkeypatch.setattr(ai_analyze, "chat", fake_chat)
    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    res1 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Chuyển 1111 2222 3333"},
    )
    assert res1.status_code == 200
    res2 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Gửi lại số 1111-2222-3333"},
    )
    assert res2.status_code == 200

    with session_local() as session:
        rows = list(
            session.scalars(
                select(CaseEntityModel)
                .where(CaseEntityModel.case_id == case_id)
                .order_by(CaseEntityModel.kind.asc())
            ).all()
        )
        assert [(r.kind, r.value_norm) for r in rows] == [
            ("account", "111122223333"),
            ("domain", "luadao-test.example"),
            ("phone", "0911222333"),
        ]
        # Xóa hồ sơ -> xóa toàn bộ thực thể liên quan
        case_row = session.get(CaseModel, case_id)
        assert case_row is not None
        session.delete(case_row)
        session.commit()

        remaining = list(
            session.scalars(select(CaseEntityModel).where(CaseEntityModel.case_id == case_id)).all()
        )
        assert remaining == []


def test_cp2_seen_in_cases_across_devices_forces_min_check_and_hides_other_details(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    shared_account_a = "8888 7777 6666"
    shared_account_b = "8888-7777-6666 (Ngân hàng Giả)"

    # 1. Thiết bị A báo hồ sơ danger, thiết bị B báo hồ sơ check, thiết bị C báo hồ sơ safe (không tính)
    ev_responses = [
        _mock_ai_evidence(risk_level="danger", accounts=[shared_account_a]),
        _mock_ai_evidence(risk_level="check", accounts=[shared_account_b]),
        _mock_ai_evidence(risk_level="safe", accounts=[shared_account_a]),
    ]
    ev_idx = 0

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, system_prompt: str | None = None, **_kwargs: Any):
        nonlocal ev_idx
        if "flagged_sentences" in (system_prompt or prompt) and ev_idx < len(ev_responses):
            out = ev_responses[ev_idx]
            ev_idx += 1
            return json.dumps(out, ensure_ascii=False), {"total_tokens": 20}, 0.1
        return (
            json.dumps(
                {
                    "status": "verdict",
                    "risk_level": "safe",
                    "scenario": None,
                    "explanation": "Người dùng báo là người quen.",
                    "request_screenshot": False,
                },
                ensure_ascii=False,
            ),
            {"total_tokens": 20},
            0.1,
        )

    monkeypatch.setattr(ai_analyze, "chat", fake_chat)
    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    case_a = client.post(
        "/api/cases",
        headers={"X-Device-Id": "dev-a"},
        json={"title": "Bí mật thiết bị A không được lộ", "channel": "zalo"},
    ).json()["id"]
    assert (
        client.post(
            f"/api/cases/{case_a}/evidence",
            headers={"X-Device-Id": "dev-a"},
            data={"kind": "text", "content": "Chuyển vào 8888 7777 6666"},
        ).status_code
        == 200
    )

    case_b = client.post(
        "/api/cases",
        headers={"X-Device-Id": "dev-b"},
        json={"title": "Bí mật thiết bị B không được lộ", "channel": "messenger"},
    ).json()["id"]
    assert (
        client.post(
            f"/api/cases/{case_b}/evidence",
            headers={"X-Device-Id": "dev-b"},
            data={"kind": "text", "content": "Nạp 8888-7777-6666"},
        ).status_code
        == 200
    )

    case_c = client.post(
        "/api/cases",
        headers={"X-Device-Id": "dev-c"},
        json={"title": "Hồ sơ an toàn thiết bị C", "channel": "sms"},
    ).json()["id"]
    assert (
        client.post(
            f"/api/cases/{case_c}/evidence",
            headers={"X-Device-Id": "dev-c"},
            data={"kind": "text", "content": "Trả nợ bạn 8888 7777 6666"},
        ).status_code
        == 200
    )

    # 2. Thiết bị B chuyển tiền gắn với chính case_b -> loại trừ case_b -> thấy N = 1 (chỉ tính case_a, bỏ safe case_c)
    check_b = client.post(
        "/api/transfers/check",
        headers={"X-Device-Id": "dev-b"},
        json={
            "amount": 100_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "8888.7777.6666",
            "note": "tra tien",
            "case_id": case_b,
        },
    )
    assert check_b.status_code == 200
    assert check_b.json()["status"] == "question"
    check_b = client.post(
        f"/api/transfers/{check_b.json()['transfer_id']}/answer",
        headers={"X-Device-Id": "dev-b"},
        json={"answer": "Người quen của tôi"},
    )
    vb = check_b.json()
    assert vb["status"] == "verdict"
    assert vb["verdict"]["seen_in_cases"] == 1
    assert vb["verdict"]["risk_level"] == "check"

    # 3. Thiết bị D chuyển tiền số tiền nhỏ tới cùng STK (không gắn case_id) -> không được pass, seen_in_cases == 2, risk_level tối thiểu check
    check_d = client.post(
        "/api/transfers/check",
        headers={"X-Device-Id": "dev-d"},
        json={
            "amount": 100_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "8888.7777.6666",
            "note": "cafe",
        },
    )
    assert check_d.status_code == 200
    assert check_d.json()["status"] == "question"
    check_d = client.post(
        f"/api/transfers/{check_d.json()['transfer_id']}/answer",
        headers={"X-Device-Id": "dev-d"},
        json={"answer": "Người quen của tôi"},
    )
    vd = check_d.json()
    assert vd["status"] == "verdict"
    assert vd["verdict"]["seen_in_cases"] == 2
    assert vd["verdict"]["risk_level"] == "check"
    assert vd["verdict"]["case_id"] is not None
    raw = json.dumps(vd, ensure_ascii=False)
    assert "Bí mật thiết bị A" not in raw
    assert "Bí mật thiết bị B" not in raw


def test_ops_cases_reads_from_case_entities_and_counts_occurrences(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    responses = [
        _mock_ai_evidence(
            risk_level="danger",
            accounts=["9999 8888 7777"],
            phones=["+84 912 345 678"],
            links=["https://WWW.Test-Ops.example/path"],
        ),
        _mock_ai_evidence(
            risk_level="check",
            accounts=["9999-8888-7777"],
            phones=["0912 000 111"],
            links=["http://other-ops.example"],
        ),
    ]
    idx = 0

    def fake_chat(*_args: Any, **_kwargs: Any):
        nonlocal idx
        out = responses[idx]
        idx += 1
        return json.dumps(out, ensure_ascii=False), {"total_tokens": 15}, 0.1

    monkeypatch.setattr(ai_analyze, "chat", fake_chat)
    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    c1 = client.post(
        "/api/cases",
        headers={"X-Device-Id": "dev-ops-1"},
        json={"title": "Ops 1", "channel": "zalo"},
    ).json()["id"]
    client.post(
        f"/api/cases/{c1}/evidence",
        headers={"X-Device-Id": "dev-ops-1"},
        data={"kind": "text", "content": "text 1"},
    )

    c2 = client.post(
        "/api/cases",
        headers={"X-Device-Id": "dev-ops-2"},
        json={"title": "Ops 2", "channel": "sms"},
    ).json()["id"]
    client.post(
        f"/api/cases/{c2}/evidence",
        headers={"X-Device-Id": "dev-ops-2"},
        data={"kind": "text", "content": "text 2"},
    )

    ops_res = client.get("/api/ops/cases")
    assert ops_res.status_code == 200
    items = {item["id"]: item for item in ops_res.json()["items"]}

    assert items[c1]["masked_accounts"] == ["******7777"]
    assert items[c1]["masked_phones"] == ["0912 *** 678"]
    assert items[c1]["link_domains"] == ["test-ops.example"]
    assert items[c1]["seen_in_cases"] == 2

    assert items[c2]["masked_accounts"] == ["******7777"]
    assert items[c2]["masked_phones"] == ["0912 *** 111"]
    assert items[c2]["link_domains"] == ["other-ops.example"]
    assert items[c2]["seen_in_cases"] == 2


def test_backfill_case_entities_is_idempotent(tmp_path: Path) -> None:
    test_engine = db.build_engine(f"sqlite:///{tmp_path / 'backfill.db'}")
    db.init_db(test_engine)
    TestSession = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)

    with TestSession() as session:
        session.add(
            CaseModel(
                id="case-bf-1",
                device_id="dev-bf",
                title="Hồ sơ cũ",
                channel="zalo",
                created_at="2026-11-25T10:00:00+07:00",
                updated_at="2026-11-25T10:05:00+07:00",
                risk_level="danger",
                reported=False,
                is_demo=False,
            )
        )
        session.add(
            EvidenceModel(
                id="ev-bf-1",
                case_id="case-bf-1",
                kind="text",
                created_at="2026-11-25T10:01:00+07:00",
                preview="test",
                image_stored=False,
                file_path=None,
                analysis_json=json.dumps(
                    _mock_ai_evidence(
                        risk_level="danger",
                        accounts=["1234 5678 9012"],
                        phones=["+84 988 777 666"],
                        links=["https://www.bf-scam.example/pay"],
                    ),
                    ensure_ascii=False,
                ),
            )
        )
        session.add(
            TransferModel(
                id="tr-bf-1",
                device_id="dev-bf",
                case_id="case-bf-1",
                amount=20_000_000,
                recipient_name="TRAN VAN GIA",
                recipient_account="5555-6666-7777",
                note="xac minh",
                status="verdict",
                created_at="2026-11-25T10:05:00+07:00",
            )
        )
        session.commit()

    with TestSession() as session:
        first_run = backfill_case_entities(session)
        assert first_run == {
            "evidences_scanned": 1,
            "transfers_scanned": 1,
            "entities_inserted": 4,
        }
        second_run = backfill_case_entities(session)
        assert second_run == {
            "evidences_scanned": 1,
            "transfers_scanned": 1,
            "entities_inserted": 0,
        }
        rows = list(
            session.scalars(
                select(CaseEntityModel).order_by(CaseEntityModel.kind.asc(), CaseEntityModel.value_norm.asc())
            ).all()
        )
        assert [(r.kind, r.value_norm) for r in rows] == [
            ("account", "123456789012"),
            ("account", "555566667777"),
            ("domain", "bf-scam.example"),
            ("phone", "0988777666"),
        ]

    test_engine.dispose()
