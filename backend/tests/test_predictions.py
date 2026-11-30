"""Kiểm thử bảng predictions, vòng đời confirmed/missed/bước cuối và nhắc dự đoán ở CP2."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze, llm as ai_llm
from app import config, db, main
from app.models import CaseModel, PredictionModel, TransferModel
from app.seed import seed_demo_data


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_pred.db"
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
    with test_session_local() as session:
        seed_demo_data(session)

    try:
        with TestClient(main.app) as test_client:
            yield test_client, test_session_local
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def _create_case(client: TestClient, device_id: str, title: str = "Hồ sơ thử dự đoán") -> str:
    res = client.post(
        "/api/cases",
        headers={"X-Device-Id": device_id},
        json={"title": title, "channel": "zalo"},
    )
    assert res.status_code == 201
    assert res.json()["predictions"] == []
    return res.json()["id"]


def _payload_step(
    *,
    scenario_id: str,
    step_index: int,
    text: str,
    accounts: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "messages": [{"sender": "other", "text": text, "step_index": step_index, "sent_at": None}],
        "entities": {
            "amounts": [],
            "accounts": accounts or [],
            "links": [],
            "phones": [],
        },
        "scenario": {"id": scenario_id, "name": "Ignored", "confidence": 0.9},
        "current_step": {"index": step_index, "total": 5, "name": "Ignored"},
        "next_step_prediction": "Ignored",
        "flagged_sentences": [],
        "risk_level": "danger",
        "advice": ["Cẩn thận."],
        "verification_question": None,
        "link_checks": [],
    }


def test_seed_demo_cong_an_has_confirmed_prediction_and_backfills(env_setup) -> None:
    client, session_local = env_setup
    res = client.get("/api/cases/demo-cong-an", headers={"X-Device-Id": "dev-judge"})
    assert res.status_code == 200
    preds = res.json()["predictions"]
    assert len(preds) == 2
    assert preds[0]["status"] == "pending"
    assert preds[0]["created_at"] == "2026-11-23T10:05:00+07:00"
    assert preds[1]["status"] == "confirmed"
    assert preds[1]["confirmed_by_evidence_id"] == "ev-cong-an-2"
    assert preds[1]["confirmed_at"] == "2026-11-23T10:05:00+07:00"

    # Mô phỏng DB đã seed hồ sơ demo từ trước khi có bảng predictions
    with session_local() as session:
        for row in session.scalars(
            select(PredictionModel).where(PredictionModel.case_id == "demo-cong-an")
        ).all():
            session.delete(row)
        session.commit()

        seed_demo_data(session)
        seed_demo_data(session)
        reseeded = session.scalars(
            select(PredictionModel).where(PredictionModel.case_id == "demo-cong-an")
        ).all()
        assert len(reseeded) == 2


def test_predictions_confirmed_missed_and_final_step(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    device_id = "dev-pred-flow"

    # 1. Đúng thứ tự bước 2 -> bước 3 -> confirmed, mới nhất đứng trước
    case_ok = _create_case(client, device_id, "Đúng bước")
    queue = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Bị dính vụ án"),
        _payload_step(scenario_id="gia-danh-cong-an", step_index=3, text="Cấm kể người nhà"),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue.pop(0), ensure_ascii=False), {}, 0.1),
    )

    r1 = client.post(
        f"/api/cases/{case_ok}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Bị dính vụ án"},
    )
    assert r1.status_code == 200
    preds1 = r1.json()["case"]["predictions"]
    assert len(preds1) == 1
    assert set(preds1[0].keys()) == {
        "text",
        "created_at",
        "status",
        "confirmed_at",
        "confirmed_by_evidence_id",
    }
    assert preds1[0]["status"] == "pending"

    r2 = client.post(
        f"/api/cases/{case_ok}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Cấm kể người nhà"},
    )
    assert r2.status_code == 200
    ev2 = r2.json()["evidence"]
    preds2 = r2.json()["case"]["predictions"]
    assert len(preds2) == 2
    assert preds2[0]["status"] == "pending"
    assert preds2[0]["created_at"] == ev2["created_at"]
    assert preds2[1]["status"] == "confirmed"
    assert preds2[1]["confirmed_by_evidence_id"] == ev2["id"]
    assert preds2[1]["confirmed_at"] == ev2["created_at"]

    # 2. Nhảy bước cùng kịch bản (bước 2 -> bước 4) -> missed
    case_skip = _create_case(client, device_id, "Nhảy bước")
    queue_skip = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Tin bước 2"),
        _payload_step(scenario_id="gia-danh-cong-an", step_index=4, text="Tin bước 4"),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue_skip.pop(0), ensure_ascii=False), {}, 0.1),
    )
    client.post(
        f"/api/cases/{case_skip}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Tin bước 2"},
    )
    r_skip = client.post(
        f"/api/cases/{case_skip}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Tin bước 4"},
    )
    assert r_skip.status_code == 200
    preds_skip = r_skip.json()["case"]["predictions"]
    assert len(preds_skip) == 2
    assert preds_skip[0]["status"] == "pending"
    assert preds_skip[1]["status"] == "missed"
    assert preds_skip[1]["confirmed_by_evidence_id"] is None
    assert preds_skip[1]["confirmed_at"] is None

    # 3. Đổi kịch bản (gia-danh-cong-an bước 2 -> dau-tu-sinh-loi bước 1) -> missed
    case_switch = _create_case(client, device_id, "Đổi kịch bản")
    queue_switch = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Tin công an"),
        _payload_step(scenario_id="dau-tu-sinh-loi", step_index=1, text="Tin đầu tư"),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue_switch.pop(0), ensure_ascii=False), {}, 0.1),
    )
    client.post(
        f"/api/cases/{case_switch}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Tin công an"},
    )
    r_switch = client.post(
        f"/api/cases/{case_switch}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Tin đầu tư"},
    )
    preds_switch = r_switch.json()["case"]["predictions"]
    assert len(preds_switch) == 2
    assert preds_switch[0]["status"] == "pending"
    assert preds_switch[1]["status"] == "missed"

    # 4. Bước cuối (bước 4 -> bước 5/5): xác nhận dự đoán cũ và KHÔNG tạo dự đoán mới
    case_last = _create_case(client, device_id, "Bước cuối")
    queue_last = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=4, text="Cài app"),
        _payload_step(scenario_id="gia-danh-cong-an", step_index=5, text="Chuyển tiền tạm giữ"),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue_last.pop(0), ensure_ascii=False), {}, 0.1),
    )
    client.post(
        f"/api/cases/{case_last}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Cài app"},
    )
    r_last = client.post(
        f"/api/cases/{case_last}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Chuyển tiền tạm giữ"},
    )
    assert r_last.status_code == 200
    assert r_last.json()["evidence"]["analysis"]["next_step_prediction"] is None
    assert r_last.json()["case"]["analysis"]["next_step_prediction"] is None
    assert any("Đây là bước cuối" in a for a in r_last.json()["evidence"]["analysis"]["advice"])
    preds_last = r_last.json()["case"]["predictions"]
    assert len(preds_last) == 1
    assert preds_last[0]["status"] == "confirmed"
    assert preds_last[0]["confirmed_by_evidence_id"] == r_last.json()["evidence"]["id"]

    # Xóa hồ sơ thì predictions xóa theo (CASCADE)
    with session_local() as session:
        c_row = session.get(CaseModel, case_ok)
        assert c_row is not None
        session.delete(c_row)
        session.commit()
        assert (
            session.scalars(
                select(PredictionModel).where(PredictionModel.case_id == case_ok)
            ).all()
            == []
        )


def test_cp2_recall_uses_prediction_created_at_confirmed_phrase_auto_link_and_vq(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    device_id = "dev-cp2-pred"

    with session_local() as session:
        session.add(
            CaseModel(
                id="case-cp2-rec",
                device_id=device_id,
                title="Hồ sơ có dự đoán đúng",
                channel="zalo",
                created_at="2026-11-25T09:00:00+07:00",
                updated_at="2026-11-27T23:55:00+07:00",
                risk_level="danger",
                scenario_json=json.dumps(
                    {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                    ensure_ascii=False,
                ),
                current_step_json=json.dumps(
                    {"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
                    ensure_ascii=False,
                ),
                analysis_json=json.dumps(
                    {
                        "messages": [],
                        "entities": {
                            "amounts": [45_000_000],
                            "accounts": ["0000 1111 2222 (Ngân hàng Giả Lập)"],
                            "links": [],
                            "phones": [],
                        },
                        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                        "current_step": {"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
                        "next_step_prediction": "Nội dung cũ trong case.",
                        "flagged_sentences": [],
                        "risk_level": "danger",
                        "advice": [],
                        "verification_question": None,
                        "link_checks": [],
                    },
                    ensure_ascii=False,
                ),
                max_amount=45_000_000,
                reported=False,
                is_demo=False,
            )
        )
        session.flush()
        from app.models import EvidenceModel

        session.add(
            EvidenceModel(
                id="ev-cp2-1",
                case_id="case-cp2-rec",
                kind="text",
                created_at="2026-11-25T14:02:00+07:00",
                preview="tin 1",
                image_stored=False,
                file_path=None,
                analysis_json=json.dumps({"messages": []}),
            )
        )
        session.add(
            EvidenceModel(
                id="ev-cp2-2",
                case_id="case-cp2-rec",
                kind="text",
                created_at="2026-11-25T14:20:00+07:00",
                preview="tin 2",
                image_stored=False,
                file_path=None,
                analysis_json=json.dumps({"messages": []}),
            )
        )
        session.flush()
        session.add(
            PredictionModel(
                id="pred-cp2-confirmed",
                case_id="case-cp2-rec",
                evidence_id="ev-cp2-1",
                scenario_id="gia-danh-cong-an",
                predicted_step_index=5,
                text="Đòi chuyển tiền vào tài khoản tạm giữ.",
                created_at="2026-11-25T14:02:00+07:00",
                status="confirmed",
                confirmed_by_evidence_id="ev-cp2-2",
                confirmed_at="2026-11-25T14:20:00+07:00",
            )
        )
        session.commit()

    captured_prompts: list[str] = []
    replies = [
        {
            "status": "question",
            "question_number": 1,
            "question": "Anh gửi giấy mời có số công văn để tôi đối chiếu ở phường trước nhé?",
            "suggested_answers": ["Họ không chịu gửi", "Họ dặn giữ bí mật"],
        },
        {
            "status": "verdict",
            "risk_level": "danger",
            "scenario": {"id": "gia-danh-cong-an", "name": "Ignored", "confidence": 0.9},
            "explanation": "Kẻ gian giả danh công an yêu cầu chuyển tiền.",
            "request_screenshot": False,
        },
    ]

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, **_kwargs: Any):
        captured_prompts.append(prompt)
        return json.dumps(replies.pop(0), ensure_ascii=False), {}, 0.1

    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    # Giao dịch không truyền case_id nhưng số tài khoản trùng với case-cp2-rec của cùng thiết bị
    r_check = client.post(
        "/api/transfers/check",
        headers={"X-Device-Id": device_id},
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "000011112222",
            "note": "xac minh",
        },
    )
    assert r_check.status_code == 200
    assert r_check.json()["status"] == "question"
    tr_id = r_check.json()["transfer_id"]

    # Prompt phải có các câu kiểm chứng từ ai/scenarios/gia-danh-cong-an.json
    assert "Anh gửi giấy mời có số công văn" in captured_prompts[0]
    assert "Cho tôi số điện thoại cơ quan" in captured_prompts[0]

    with session_local() as session:
        tr_row = session.get(TransferModel, tr_id)
        assert tr_row is not None
        assert tr_row.case_id == "case-cp2-rec"

    r_ans = client.post(
        f"/api/transfers/{tr_id}/answer",
        headers={"X-Device-Id": device_id},
        json={"answer": "Họ không chịu gửi"},
    )
    assert r_ans.status_code == 200
    verdict = r_ans.json()["verdict"]
    assert verdict["case_id"] == "case-cp2-rec"
    # Lấy giờ 14:02 ngày 25/11 của dự đoán, KHÔNG phải updated_at 23:55 ngày 27/11, và có cụm confirmed
    assert verdict["explanation"].startswith(
        "Lúc 14:02 ngày 25/11, hồ sơ này đã báo trước: Đòi chuyển tiền vào tài khoản tạm giữ, và họ đã làm đúng như vậy."
    )

    # Thiết bị khác dùng cùng số tài khoản 0000 1111 2222 (trùng cả demo-dau-tu lẫn device kia) KHÔNG được tự gắn
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (
            json.dumps(
                {
                    "status": "verdict",
                    "risk_level": "check",
                    "scenario": None,
                    "explanation": "Cần kiểm tra.",
                    "request_screenshot": True,
                },
                ensure_ascii=False,
            ),
            {},
            0.1,
        ),
    )
    r_other = client.post(
        "/api/transfers/check",
        headers={"X-Device-Id": "dev-other-device"},
        json={
            "amount": 10_000_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "chuyen tien",
        },
    )
    assert r_other.status_code == 200
    assert r_other.json()["status"] == "question"
    r_other = client.post(
        f"/api/transfers/{r_other.json()['transfer_id']}/answer",
        headers={"X-Device-Id": "dev-other-device"},
        json={"answer": "Không"},
    )
    other_verdict = r_other.json()["verdict"]
    assert other_verdict["case_id"] not in {"case-cp2-rec", "demo-dau-tu"}
    assert "hồ sơ này đã báo trước" not in other_verdict["explanation"]


def test_fallback_result_neither_confirms_nor_creates_predictions(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, llm_fallback_model="bedrock:us.amazon.nova-pro-v1:0"),
    )
    device_id = "dev-pred-fallback"
    case_id = _create_case(client, device_id, "Dự phòng không chấm dự đoán")

    primary_down = {"value": False}

    def fake_chat(prompt, image_bytes=None, model=None, timeout=55, **_kwargs):
        if model == "test-model" and primary_down["value"]:
            raise ai_analyze.urllib.error.URLError("upstream 521")
        step = 3 if primary_down["value"] else 2
        payload = _payload_step(scenario_id="gia-danh-cong-an", step_index=step, text=f"Bước {step}")
        return json.dumps(payload, ensure_ascii=False), {}, 0.1

    monkeypatch.setattr(ai_analyze, "chat", fake_chat)

    # Model chính chạy: tạo một dự đoán đang chờ cho bước 3
    r1 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Bước 2"},
    )
    assert r1.status_code == 200
    preds1 = r1.json()["case"]["predictions"]
    assert [p["status"] for p in preds1] == ["pending"]

    # Model chính lỗi, model dự phòng trả đúng bước 3: không xác nhận, không tạo dự đoán mới
    primary_down["value"] = True
    r2 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Bước 3"},
    )
    assert r2.status_code == 200
    body = r2.json()
    assert body["evidence"]["analysis"]["analysis_source"] == "fallback"
    assert body["evidence"]["analysis"]["next_step_prediction"] is None
    preds2 = body["case"]["predictions"]
    assert [p["status"] for p in preds2] == ["pending"]
    assert preds2[0]["created_at"] == preds1[0]["created_at"]


def _run_cp2_to_verdict(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    *,
    device_id: str,
    case_id: str,
    account: str = "0000 7777 8888",
) -> dict[str, Any]:
    replies = [
        {
            "status": "question",
            "question_number": 1,
            "question": "Người này có giục bạn chuyển tiền ngay không?",
            "suggested_answers": ["Có, họ giục chuyển gấp"],
        },
        {
            "status": "verdict",
            "risk_level": "danger",
            "scenario": {"id": "gia-danh-cong-an", "name": "Ignored", "confidence": 0.9},
            "explanation": "Dấu hiệu lừa đảo rõ ràng, bạn dừng chuyển tiền.",
            "request_screenshot": False,
        },
    ]
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (json.dumps(replies.pop(0), ensure_ascii=False), {}, 0.1),
    )
    r_check = client.post(
        "/api/transfers/check",
        headers={"X-Device-Id": device_id},
        json={
            "amount": 20_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": account,
            "note": "xac minh",
            "case_id": case_id,
        },
    )
    assert r_check.status_code == 200
    tr_id = r_check.json()["transfer_id"]
    r_ans = client.post(
        f"/api/transfers/{tr_id}/answer",
        headers={"X-Device-Id": device_id},
        json={"answer": "Có, họ giục chuyển gấp"},
    )
    assert r_ans.status_code == 200
    return r_ans.json()["verdict"]


def test_cp2_final_step_case_warns_without_da_bao_truoc_and_real_prediction_still_recalls(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    device_id = "dev-cp2-final-step"

    # 1. Hồ sơ thêm bằng chứng ngay ở bước cuối 5/5 -> CP2 khuyên ngắn, không ghép "đã báo trước"
    case_final = _create_case(client, device_id, "Vào thẳng bước cuối")
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (
            json.dumps(
                _payload_step(
                    scenario_id="gia-danh-cong-an",
                    step_index=5,
                    text="Chuyển tiền vào tài khoản tạm giữ",
                    accounts=["0000 7777 8888"],
                ),
                ensure_ascii=False,
            ),
            {},
            0.1,
        ),
    )
    r_ev = client.post(
        f"/api/cases/{case_final}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Chuyển tiền vào tài khoản tạm giữ"},
    )
    assert r_ev.status_code == 200
    assert r_ev.json()["case"]["predictions"] == []

    verdict_final = _run_cp2_to_verdict(
        client, monkeypatch, device_id=device_id, case_id=case_final
    )
    assert verdict_final["explanation"].startswith(
        "Hồ sơ này đã tới bước cuối của chiêu lừa, kẻ gian sắp đòi tiền. Bạn đừng chuyển tiền."
    )
    assert "đã báo trước" not in verdict_final["explanation"]

    # 2. Dữ liệu cũ ở bước cuối vẫn lưu câu "Đây là bước cuối..." trong analysis_json hoặc PredictionModel lệch bước
    with session_local() as session:
        session.add(
            CaseModel(
                id="case-legacy-final",
                device_id=device_id,
                title="Hồ sơ dữ liệu cũ bước cuối",
                channel="zalo",
                created_at="2026-11-25T09:00:00+07:00",
                updated_at="2026-11-25T10:00:00+07:00",
                risk_level="danger",
                scenario_json=json.dumps(
                    {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                    ensure_ascii=False,
                ),
                current_step_json=json.dumps(
                    {"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
                    ensure_ascii=False,
                ),
                analysis_json=json.dumps(
                    {
                        "messages": [],
                        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
                        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                        "current_step": {"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
                        "next_step_prediction": "Đây là bước cuối của kịch bản. Dừng chuyển tiền và liên hệ công an, ngân hàng ngay.",
                        "flagged_sentences": [],
                        "risk_level": "danger",
                        "advice": [],
                        "verification_question": None,
                        "link_checks": [],
                    },
                    ensure_ascii=False,
                ),
                max_amount=None,
                reported=False,
                is_demo=False,
            )
        )
        session.flush()
        from app.models import EvidenceModel

        session.add(
            EvidenceModel(
                id="ev-legacy-1",
                case_id="case-legacy-final",
                kind="text",
                created_at="2026-11-25T10:00:00+07:00",
                preview="tin cuối",
                image_stored=False,
                file_path=None,
                analysis_json=json.dumps({"messages": []}),
            )
        )
        session.flush()
        session.add(
            PredictionModel(
                id="pred-legacy-bad",
                case_id="case-legacy-final",
                evidence_id="ev-legacy-1",
                scenario_id="gia-danh-cong-an",
                predicted_step_index=6,
                text="Đây là bước cuối của kịch bản. Dừng chuyển tiền và liên hệ công an, ngân hàng ngay.",
                created_at="2026-11-25T10:00:00+07:00",
                status="pending",
                confirmed_by_evidence_id=None,
                confirmed_at=None,
            )
        )
        session.commit()

    verdict_legacy = _run_cp2_to_verdict(
        client, monkeypatch, device_id=device_id, case_id="case-legacy-final"
    )
    assert verdict_legacy["explanation"].startswith(
        "Hồ sơ này đã tới bước cuối của chiêu lừa, kẻ gian sắp đòi tiền. Bạn đừng chuyển tiền."
    )
    assert "đã báo trước" not in verdict_legacy["explanation"]

    # 3. Hồ sơ đang ở bước 3/5 có dự đoán thật (pending) -> vẫn nhắc "hồ sơ này đã báo trước" như cũ
    case_mid = _create_case(client, device_id, "Đang ở bước 3")
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (
            json.dumps(
                _payload_step(scenario_id="gia-danh-cong-an", step_index=3, text="Giữ bí mật"),
                ensure_ascii=False,
            ),
            {},
            0.1,
        ),
    )
    r_mid = client.post(
        f"/api/cases/{case_mid}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Giữ bí mật"},
    )
    assert r_mid.status_code == 200
    assert len(r_mid.json()["case"]["predictions"]) == 1

    verdict_mid = _run_cp2_to_verdict(
        client, monkeypatch, device_id=device_id, case_id=case_mid
    )
    assert "hồ sơ này đã báo trước:" in verdict_mid["explanation"]
    assert "Hồ sơ này đã tới bước cuối" not in verdict_mid["explanation"]


def test_repeat_or_step_back_keeps_pending_prediction_without_duplicates(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    device_id = "dev-pred-repeat"

    # 1. Lặp lại cùng bước (bước 2 -> bước 2 -> bước 3): giữ pending và chỉ xác nhận 1 bản ghi duy nhất
    case_repeat = _create_case(client, device_id, "Lặp lại bước 2")
    queue_repeat = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Bị dính vụ án lần 1"),
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Bị dính vụ án lần 2"),
        _payload_step(scenario_id="gia-danh-cong-an", step_index=3, text="Cấm kể người nhà"),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue_repeat.pop(0), ensure_ascii=False), {}, 0.1),
    )

    r1 = client.post(
        f"/api/cases/{case_repeat}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Bị dính vụ án lần 1"},
    )
    assert r1.status_code == 200
    preds1 = r1.json()["case"]["predictions"]
    assert len(preds1) == 1
    assert preds1[0]["status"] == "pending"

    r2 = client.post(
        f"/api/cases/{case_repeat}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Bị dính vụ án lần 2"},
    )
    assert r2.status_code == 200
    preds2 = r2.json()["case"]["predictions"]
    assert len(preds2) == 1
    assert preds2[0]["status"] == "pending"
    assert preds2[0]["created_at"] == preds1[0]["created_at"]

    r3 = client.post(
        f"/api/cases/{case_repeat}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Cấm kể người nhà"},
    )
    assert r3.status_code == 200
    ev3 = r3.json()["evidence"]
    preds3 = r3.json()["case"]["predictions"]
    assert len(preds3) == 2
    assert preds3[0]["status"] == "pending"
    assert preds3[0]["created_at"] == ev3["created_at"]
    assert preds3[1]["status"] == "confirmed"
    assert preds3[1]["confirmed_by_evidence_id"] == ev3["id"]

    # 2. Lùi bước nhẹ do thiếu ngữ cảnh (bước 3 -> bước 2): giữ pending bước 4, không chèn dự đoán bước 3
    case_back = _create_case(client, device_id, "Lùi bước nhẹ")
    queue_back = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=3, text="Giữ bí mật"),
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Nhắc lại vụ án"),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue_back.pop(0), ensure_ascii=False), {}, 0.1),
    )
    rb1 = client.post(
        f"/api/cases/{case_back}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Giữ bí mật"},
    )
    assert rb1.status_code == 200
    assert len(rb1.json()["case"]["predictions"]) == 1

    rb2 = client.post(
        f"/api/cases/{case_back}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Nhắc lại vụ án"},
    )
    assert rb2.status_code == 200
    preds_back = rb2.json()["case"]["predictions"]
    assert len(preds_back) == 1
    assert preds_back[0]["status"] == "pending"
    assert preds_back[0]["created_at"] == rb1.json()["case"]["predictions"][0]["created_at"]


def test_cp2_recall_never_uses_missed_prediction_or_stale_step_at_final(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    device_id = "dev-cp2-missed"

    # 1. Vụ nhảy từ bước 2 -> bước 5/5 (giống kiem-sat-vien-da-nang): dự đoán bước 3 bị missed, CP2 không được nhắc
    case_jump = _create_case(client, device_id, "Nhảy thẳng lên bước cuối")
    queue_jump = [
        _payload_step(scenario_id="gia-danh-cong-an", step_index=2, text="Dính đơn tố cáo"),
        _payload_step(
            scenario_id="gia-danh-cong-an",
            step_index=5,
            text="Chuyển tiền dàn xếp",
            accounts=["0000 4444 5555"],
        ),
    ]
    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (json.dumps(queue_jump.pop(0), ensure_ascii=False), {}, 0.1),
    )
    client.post(
        f"/api/cases/{case_jump}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Dính đơn tố cáo"},
    )
    r_jump = client.post(
        f"/api/cases/{case_jump}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Chuyển tiền dàn xếp"},
    )
    assert r_jump.status_code == 200
    preds_jump = r_jump.json()["case"]["predictions"]
    assert len(preds_jump) == 1
    assert preds_jump[0]["status"] == "missed"

    verdict_jump = _run_cp2_to_verdict(
        client,
        monkeypatch,
        device_id=device_id,
        case_id=case_jump,
        account="0000 4444 5555",
    )
    assert verdict_jump["explanation"].startswith(
        "Hồ sơ này đã tới bước cuối của chiêu lừa, kẻ gian sắp đòi tiền. Bạn đừng chuyển tiền."
    )
    assert "hồ sơ này đã báo trước" not in verdict_jump["explanation"]
    assert "Đe dọa, ép giữ bí mật" not in verdict_jump["explanation"]

    # 2. Hồ sơ ở bước 4/5 (chưa cuối) nhưng prediction mới nhất đang ở trạng thái missed -> cũng không được nhắc
    with session_local() as session:
        session.add(
            CaseModel(
                id="case-mid-missed",
                device_id=device_id,
                title="Bước 4 nhưng dự đoán bước 3 bị missed",
                channel="zalo",
                created_at="2026-11-25T09:00:00+07:00",
                updated_at="2026-11-25T10:00:00+07:00",
                risk_level="danger",
                scenario_json=json.dumps(
                    {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                    ensure_ascii=False,
                ),
                current_step_json=json.dumps(
                    {"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"},
                    ensure_ascii=False,
                ),
                analysis_json=json.dumps(
                    {
                        "messages": [],
                        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
                        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                        "current_step": {"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"},
                        "next_step_prediction": "Đe dọa, ép giữ bí mật.",
                        "flagged_sentences": [],
                        "risk_level": "danger",
                        "advice": [],
                        "verification_question": None,
                        "link_checks": [],
                    },
                    ensure_ascii=False,
                ),
                max_amount=None,
                reported=False,
                is_demo=False,
            )
        )
        session.flush()
        from app.models import EvidenceModel

        session.add(
            EvidenceModel(
                id="ev-mid-missed-1",
                case_id="case-mid-missed",
                kind="text",
                created_at="2026-11-25T10:00:00+07:00",
                preview="tin",
                image_stored=False,
                file_path=None,
                analysis_json=json.dumps({"messages": []}),
            )
        )
        session.flush()
        session.add(
            PredictionModel(
                id="pred-mid-missed",
                case_id="case-mid-missed",
                evidence_id="ev-mid-missed-1",
                scenario_id="gia-danh-cong-an",
                predicted_step_index=3,
                text="Đe dọa, ép giữ bí mật.",
                created_at="2026-11-25T10:00:00+07:00",
                status="missed",
                confirmed_by_evidence_id=None,
                confirmed_at=None,
            )
        )
        session.commit()

    verdict_mid_missed = _run_cp2_to_verdict(
        client, monkeypatch, device_id=device_id, case_id="case-mid-missed"
    )
    assert "hồ sơ này đã báo trước" not in verdict_mid_missed["explanation"]
    assert "Đe dọa, ép giữ bí mật" not in verdict_mid_missed["explanation"]

    # 3. Hồ sơ ở bước 5/5 nhưng prediction mới nhất lại là confirmed cho bước 2 (cũ) -> chỉ hiện câu cảnh báo bước cuối
    with session_local() as session:
        session.add(
            CaseModel(
                id="case-final-old-confirmed",
                device_id=device_id,
                title="Bước 5 nhưng confirmed cũ ở bước 2",
                channel="zalo",
                created_at="2026-11-25T09:00:00+07:00",
                updated_at="2026-11-25T10:00:00+07:00",
                risk_level="danger",
                scenario_json=json.dumps(
                    {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                    ensure_ascii=False,
                ),
                current_step_json=json.dumps(
                    {"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
                    ensure_ascii=False,
                ),
                analysis_json=json.dumps(
                    {
                        "messages": [],
                        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
                        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.9},
                        "current_step": {"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
                        "next_step_prediction": None,
                        "flagged_sentences": [],
                        "risk_level": "danger",
                        "advice": [],
                        "verification_question": None,
                        "link_checks": [],
                    },
                    ensure_ascii=False,
                ),
                max_amount=None,
                reported=False,
                is_demo=False,
            )
        )
        session.flush()
        session.add(
            EvidenceModel(
                id="ev-old-conf-1",
                case_id="case-final-old-confirmed",
                kind="text",
                created_at="2026-11-25T10:00:00+07:00",
                preview="tin",
                image_stored=False,
                file_path=None,
                analysis_json=json.dumps({"messages": []}),
            )
        )
        session.flush()
        session.add(
            PredictionModel(
                id="pred-old-conf",
                case_id="case-final-old-confirmed",
                evidence_id="ev-old-conf-1",
                scenario_id="gia-danh-cong-an",
                predicted_step_index=2,
                text="Báo nạn nhân dính vụ án.",
                created_at="2026-11-25T10:00:00+07:00",
                status="confirmed",
                confirmed_by_evidence_id="ev-old-conf-1",
                confirmed_at="2026-11-25T10:05:00+07:00",
            )
        )
        session.commit()

    verdict_old_conf = _run_cp2_to_verdict(
        client, monkeypatch, device_id=device_id, case_id="case-final-old-confirmed"
    )
    assert verdict_old_conf["explanation"].startswith(
        "Hồ sơ này đã tới bước cuối của chiêu lừa, kẻ gian sắp đòi tiền. Bạn đừng chuyển tiền."
    )
    assert "hồ sơ này đã báo trước" not in verdict_old_conf["explanation"]
    assert "Báo nạn nhân dính vụ án" not in verdict_old_conf["explanation"]
