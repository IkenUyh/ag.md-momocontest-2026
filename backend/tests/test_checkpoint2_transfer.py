"""Kiểm thử Checkpoint 2: transfer_ai adapter, trạng thái asking, tối đa 3 câu, bọc verdict và tự mở hồ sơ."""

from __future__ import annotations

import json
import logging
import urllib.error
from dataclasses import replace
from pathlib import Path
from typing import Any

import jsonschema
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from ai import llm as ai_llm
from app import config, db, main
from app.models import CaseModel, TransferModel, list_turns_for_transfer

TRANSFER_SCHEMA = json.loads(
    (config.REPO_ROOT / "ai" / "schemas" / "transfer_check.schema.json").read_text(encoding="utf-8")
)


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_c2.db"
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


def test_transfer_small_trusted_passes_without_ai(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-pass"}

    def fail_if_called(*_args: Any, **_kwargs: Any):
        raise AssertionError("Không được gọi LLM với giao dịch an toàn đi thẳng")

    monkeypatch.setattr(ai_llm, "chat", fail_if_called)

    res = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 150_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "Tien hang",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "pass"
    transfer_id = body["transfer_id"]

    fin = client.post(
        f"/api/transfers/{transfer_id}/answer",
        headers=headers,
        json={"answer": "Trả lời thêm"},
    )
    assert fin.status_code == 409
    assert fin.json()["error"]["code"] == "TRANSFER_FINISHED"


def test_transfer_risky_to_safe_verdict_and_no_auto_case(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-safe"}

    responses = [
        {
            "status": "question",
            "question_number": 1,
            "question": "Bạn quen người nhận như thế nào?",
            "suggested_answers": ["Người thân, tôi đã gọi xác nhận", "Chỉ quen qua mạng"],
        },
        {
            "status": "verdict",
            "risk_level": "safe",
            "scenario": None,
            "explanation": "Bạn đã gọi điện trực tiếp xác nhận với người thân.",
            "request_screenshot": False,
        },
    ]
    calls = 0

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55):
        nonlocal calls
        out = responses[calls]
        calls += 1
        return json.dumps(out, ensure_ascii=False), {"total_tokens": 30}, 0.2

    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    start_res = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 10_000_000,
            "recipient_name": "NGUYEN THI GIA",
            "recipient_account": "0000 5555 6666",
            "note": "Gui tien cho me",
        },
    )
    assert start_res.status_code == 200
    q1 = start_res.json()
    assert q1["status"] == "question"
    assert q1["question_number"] == 1
    transfer_id = q1["transfer_id"]

    # Kiểm tra trạng thái DB phải là asking và lưu lượt 1
    with session_local() as session:
        tr_row = session.get(TransferModel, transfer_id)
        assert tr_row is not None
        assert tr_row.status == "asking"
        turns = list_turns_for_transfer(session, transfer_id)
        assert len(turns) == 1
        assert turns[0].answer is None

    ans_res = client.post(
        f"/api/transfers/{transfer_id}/answer",
        headers=headers,
        json={"answer": "Người thân, tôi đã gọi xác nhận"},
    )
    assert ans_res.status_code == 200
    body = ans_res.json()
    assert body["transfer_id"] == transfer_id
    assert body["status"] == "verdict"
    assert body["verdict"]["risk_level"] == "safe"
    assert body["verdict"]["scenario"] is None
    assert body["verdict"]["request_screenshot"] is False
    assert body["verdict"]["case_id"] is None

    # Không tạo case tự động cho thiết bị này khi kết luận safe (chỉ còn hồ sơ demo)
    cases_res = client.get("/api/cases", headers=headers)
    assert [c for c in cases_res.json()["items"] if not c["is_demo"]] == []


def test_transfer_risky_to_danger_verdict_opens_case_with_scenario_title(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-danger"}

    responses = [
        {
            "status": "question",
            "question_number": 1,
            "question": "Bạn có quen người nhận ngoài đời không?",
            "suggested_answers": ["Chỉ quen qua mạng", "Người thân ngoài đời"],
        },
        {
            "status": "question",
            "question_number": 2,
            "question": "Có ai dặn bạn giữ bí mật và chuyển gấp không?",
            "suggested_answers": ["Có, dặn giữ bí mật", "Không"],
        },
        {
            "status": "verdict",
            "risk_level": "danger",
            "scenario": {
                "id": "gia-danh-cong-an",
                "name": "Tên bất kỳ bị ghi đè",
                "confidence": 0.86,
            },
            "explanation": "Có dấu hiệu giả danh công an yêu cầu chuyển tiền gấp và giữ bí mật.",
            "request_screenshot": True,
        },
    ]
    calls = 0

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55):
        nonlocal calls
        out = responses[calls]
        calls += 1
        return json.dumps(out, ensure_ascii=False), {"total_tokens": 45}, 0.2

    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    start = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "chuyen tien xac minh ho so",
        },
    ).json()
    tr_id = start["transfer_id"]

    res2 = client.post(
        f"/api/transfers/{tr_id}/answer",
        headers=headers,
        json={"answer": "Chỉ quen qua mạng"},
    )
    assert res2.status_code == 200
    assert res2.json()["question_number"] == 2

    res3 = client.post(
        f"/api/transfers/{tr_id}/answer",
        headers=headers,
        json={"answer": "Có, dặn giữ bí mật"},
    )
    assert res3.status_code == 200
    v_body = res3.json()
    assert v_body["status"] == "verdict"
    verdict = v_body["verdict"]
    assert verdict["risk_level"] == "danger"
    assert verdict["scenario"]["id"] == "gia-danh-cong-an"
    assert verdict["scenario"]["name"] == "Giả danh công an điều tra"
    assert verdict["request_screenshot"] is True
    opened_case_id = verdict["case_id"]
    assert opened_case_id is not None

    case_detail = client.get(f"/api/cases/{opened_case_id}", headers=headers)
    assert case_detail.status_code == 200
    case_json = case_detail.json()
    assert case_json["channel"] == "other"
    assert case_json["title"] == "Giả danh công an điều tra"
    assert case_json["risk_level"] == "danger"

    with session_local() as session:
        case_row = session.get(CaseModel, opened_case_id)
        assert case_row is not None
        assert case_row.max_amount == 45_000_000

    # Hồ sơ tự mở chưa có bằng chứng, số tài khoản người nhận lấy từ giao dịch
    ops_items = client.get("/api/ops/cases").json()["items"]
    ops_case = next(item for item in ops_items if item["id"] == opened_case_id)
    assert ops_case["masked_accounts"] == ["******2222"]

    def failing_chat(*args, **kwargs):
        raise RuntimeError("không gọi AI khi soạn đơn trong test")

    monkeypatch.setattr(ai_llm, "chat", failing_chat)
    rep = client.post(f"/api/cases/{opened_case_id}/report", headers=headers, json={})
    assert rep.status_code == 200
    assert "- Tài khoản nhận tiền: 0000 1111 2222" in rep.json()["complaint_text"]


def test_transfer_linked_case_preserves_id_passes_summary_and_raises_max_amount(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-linked"}

    # Tạo hồ sơ với 1 bằng chứng sẵn
    with session_local() as session:
        session.add(
            CaseModel(
                id="case-linked-1",
                device_id="dev-c2-linked",
                title="Hồ sơ công an giả",
                channel="zalo",
                created_at="2026-11-26T09:00:00+07:00",
                updated_at="2026-11-26T09:05:00+07:00",
                risk_level="check",
                scenario_json=json.dumps(
                    {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.75},
                    ensure_ascii=False,
                ),
                current_step_json=json.dumps(
                    {"index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật"},
                    ensure_ascii=False,
                ),
                analysis_json=json.dumps(
                    {
                        "messages": [
                            {"sender": "other", "text": "Chuyển tiền tạm giữ nhanh", "step_index": 3, "sent_at": None}
                        ],
                        "entities": {"amounts": [10_000_000], "accounts": ["0000 1111 2222"], "links": [], "phones": []},
                        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.75},
                        "current_step": {"index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật"},
                        "next_step_prediction": "Yêu cầu cài app.",
                        "flagged_sentences": [],
                        "risk_level": "check",
                        "advice": [],
                        "verification_question": None,
                        "link_checks": [],
                    },
                    ensure_ascii=False,
                ),
                max_amount=10_000_000,
                reported=False,
                is_demo=False,
            )
        )
        session.commit()

    captured_prompts: list[str] = []

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55):
        captured_prompts.append(prompt)
        return (
            json.dumps(
                {
                    "status": "verdict",
                    "risk_level": "danger",
                    "scenario": {"id": "gia-danh-cong-an", "name": "Ignored", "confidence": 0.9},
                    "explanation": "Khớp kịch bản giả danh công an đang theo dõi trong hồ sơ.",
                    "request_screenshot": True,
                },
                ensure_ascii=False,
            ),
            {},
            0.1,
        )

    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    res = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 30_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "tam giu",
            "case_id": "case-linked-1",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "verdict"
    assert body["verdict"]["case_id"] == "case-linked-1"
    assert "Giả danh công an điều tra" in captured_prompts[0]
    assert "Chuyển tiền tạm giữ nhanh" in captured_prompts[0]
    assert "Yêu cầu cài app." in captured_prompts[0]
    # Kết luận nhắc lại dự đoán kèm giờ cập nhật hồ sơ
    assert body["verdict"]["explanation"].startswith(
        "Lúc 09:05 ngày 26/11, hồ sơ này đã báo trước: Yêu cầu cài app."
    )

    with session_local() as session:
        refreshed = session.get(CaseModel, "case-linked-1")
        assert refreshed is not None
        assert refreshed.max_amount == 30_000_000


def test_transfer_hard_caps_at_three_questions_even_if_model_keeps_asking(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-cap3"}

    def always_ask_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55):
        return (
            json.dumps(
                {
                    "status": "question",
                    "question_number": 1,
                    "question": "Câu hỏi nối tiếp từ model?",
                    "suggested_answers": ["Đúng", "Không phải"],
                },
                ensure_ascii=False,
            ),
            {},
            0.1,
        )

    monkeypatch.setattr(ai_llm, "chat", always_ask_chat)

    start = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 20_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "nop tien",
        },
    ).json()
    tr_id = start["transfer_id"]
    assert start["question_number"] == 1

    # Lượt trả lời 1 -> hỏi câu 2
    r1 = client.post(f"/api/transfers/{tr_id}/answer", headers=headers, json={"answer": "Họ xưng công an"})
    assert r1.status_code == 200
    assert r1.json()["status"] == "question"
    assert r1.json()["question_number"] == 2

    # Lượt trả lời 2 -> hỏi câu 3
    r2 = client.post(f"/api/transfers/{tr_id}/answer", headers=headers, json={"answer": "Họ bảo phải chuyển ngay"})
    assert r2.status_code == 200
    assert r2.json()["status"] == "question"
    assert r2.json()["question_number"] == 3

    # Lượt trả lời 3 -> BẮT BUỘC ép sang verdict dù model trả question
    r3 = client.post(f"/api/transfers/{tr_id}/answer", headers=headers, json={"answer": "Họ dặn giữ bí mật"})
    assert r3.status_code == 200
    body = r3.json()
    assert body["status"] == "verdict"
    assert body["verdict"]["risk_level"] == "danger"
    assert body["verdict"]["case_id"] is not None
    # Khớp transfer_check.schema.json sau khi mở gói
    jsonschema.validate(
        {
            "status": "verdict",
            "risk_level": body["verdict"]["risk_level"],
            "scenario": body["verdict"]["scenario"],
            "explanation": body["verdict"]["explanation"],
            "request_screenshot": body["verdict"]["request_screenshot"],
        },
        TRANSFER_SCHEMA,
    )


def test_transfer_ai_errors_503_504_allow_retry_and_preserve_privacy(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-err"}
    secret_answer = "CAU_TRA_LOI_BI_MAT_999"

    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (
            json.dumps(
                {
                    "status": "question",
                    "question_number": 1,
                    "question": "Bạn chuyển tiền cho ai?",
                    "suggested_answers": ["Người thân", "Người lạ"],
                },
                ensure_ascii=False,
            ),
            {},
            0.1,
        ),
    )
    tr_id = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 8_000_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "0000 7777 8888",
            "note": "chuyen tien",
        },
    ).json()["transfer_id"]

    # 1. Timeout -> 504 AI_TIMEOUT, không mất trạng thái câu hỏi hiện tại và không log câu trả lời
    monkeypatch.setattr(ai_llm, "chat", lambda *_a, **_k: (_ for _ in ()).throw(TimeoutError("timeout")))
    with caplog.at_level(logging.INFO, logger="backend"):
        r_to = client.post(f"/api/transfers/{tr_id}/answer", headers=headers, json={"answer": secret_answer})
    assert r_to.status_code == 504
    assert r_to.json()["error"]["code"] == "AI_TIMEOUT"
    assert secret_answer not in caplog.text

    # 2. URLError -> 503 AI_UNAVAILABLE
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(urllib.error.URLError("down")),
    )
    r_503 = client.post(f"/api/transfers/{tr_id}/answer", headers=headers, json={"answer": secret_answer})
    assert r_503.status_code == 503
    assert r_503.json()["error"]["code"] == "AI_UNAVAILABLE"

    # 3. Gửi lại câu trả lời khi AI phục hồi -> thành công bình thường
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (
            json.dumps(
                {
                    "status": "verdict",
                    "risk_level": "safe",
                    "scenario": None,
                    "explanation": "An toàn.",
                    "request_screenshot": False,
                },
                ensure_ascii=False,
            ),
            {},
            0.1,
        ),
    )
    r_ok = client.post(f"/api/transfers/{tr_id}/answer", headers=headers, json={"answer": "Người thân đã gọi điện"})
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "verdict"


def test_transfer_validation_and_not_found_errors(env_setup) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-val"}

    bad_amt = client.post(
        "/api/transfers/check",
        headers=headers,
        json={"amount": 0, "recipient_name": "A", "recipient_account": "123"},
    )
    assert bad_amt.status_code == 422
    assert bad_amt.json()["error"]["code"] == "VALIDATION_ERROR"

    bad_case = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 100_000,
            "recipient_name": "Cô Giả",
            "recipient_account": "0900 000 002",
            "case_id": "case-khong-ton-tai",
        },
    )
    assert bad_case.status_code == 404
    assert bad_case.json()["error"]["code"] == "CASE_NOT_FOUND"

    bad_tr = client.post(
        "/api/transfers/tr-khong-co/answer",
        headers=headers,
        json={"answer": "Xin chào"},
    )
    assert bad_tr.status_code == 404
    assert bad_tr.json()["error"]["code"] == "TRANSFER_NOT_FOUND"
