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

from ai import analyze as ai_analyze, llm as ai_llm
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

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, **_kwargs: Any):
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
    assert body["verdict"]["fallback"] is False

    # Không tạo case tự động cho thiết bị này khi kết luận safe (chỉ còn hồ sơ demo)
    cases_res = client.get("/api/cases", headers=headers)
    assert [c for c in cases_res.json()["items"] if not c["is_demo"]] == []


def test_transfer_first_turn_always_asks_even_if_model_returns_verdict(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-first-ask"}

    verdict = {
        "status": "verdict",
        "risk_level": "danger",
        "scenario": {"id": "gia-danh-cong-an", "name": "x", "confidence": 0.95},
        "explanation": "Có dấu hiệu giả danh công an yêu cầu chuyển tiền tạm giữ.",
        "request_screenshot": True,
    }
    prompts: list[str] = []

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, **_kwargs: Any):
        prompts.append(prompt)
        return json.dumps(verdict, ensure_ascii=False), {"total_tokens": 30}, 0.2

    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    start = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "chuyen tien tam giu xac minh vu an",
        },
    )
    assert start.status_code == 200
    q1 = start.json()
    # Model trả kết luận ngay, BE vẫn hỏi câu đầu theo kịch bản đoán từ nội dung chuyển khoản
    assert q1["status"] == "question"
    assert q1["question_number"] == 1
    assert "công an" in q1["question"]
    assert 2 <= len(q1["suggested_answers"]) <= 4
    assert "lượt đầu" in prompts[0]

    with session_local() as session:
        tr_row = session.get(TransferModel, q1["transfer_id"])
        assert tr_row is not None
        assert tr_row.status == "asking"

    ans = client.post(
        f"/api/transfers/{q1['transfer_id']}/answer",
        headers=headers,
        json={"answer": "Có, họ nói là công an"},
    )
    assert ans.status_code == 200
    body = ans.json()
    assert body["status"] == "verdict"
    assert body["verdict"]["risk_level"] == "danger"
    assert body["verdict"]["fallback"] is False
    assert "lượt đầu" not in prompts[1]


def test_first_question_falls_back_to_generic_without_scenario() -> None:
    from app.services.transfer_ai import build_first_question

    out = build_first_question(note="tien an trua", scenario_id=None)
    jsonschema.validate(out, TRANSFER_SCHEMA)
    assert out["question_number"] == 1
    assert out["question"].startswith("Ai đang yêu cầu")

    linked = build_first_question(note="", scenario_id="muon-tien-nguoi-quen")
    assert "gọi điện" in linked["question"]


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

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, **_kwargs: Any):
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
            "recipient_account": "1234 5678 9999",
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
    assert verdict["fallback"] is False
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
    assert ops_case["masked_accounts"] == ["******9999"]

    def failing_chat(*args, **kwargs):
        raise RuntimeError("không gọi AI khi soạn đơn trong test")

    monkeypatch.setattr(ai_llm, "chat", failing_chat)
    rep = client.post(f"/api/cases/{opened_case_id}/report", headers=headers, json={})
    assert rep.status_code == 200
    assert "- Tài khoản nhận tiền: 1234 5678 9999" in rep.json()["complaint_text"]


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

    def fake_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, **_kwargs: Any):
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
    # Lượt đầu luôn là câu hỏi, kết luận đến sau câu trả lời đầu tiên
    q1 = res.json()
    assert q1["status"] == "question"
    assert "công an" in q1["question"]
    res = client.post(
        f"/api/transfers/{q1['transfer_id']}/answer",
        headers=headers,
        json={"answer": "Có, họ nói là công an"},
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

    def always_ask_chat(prompt: str, image_bytes=None, model=None, timeout: float = 55, **_kwargs: Any):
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


def test_transfer_ai_errors_fallback_to_hard_rules_and_preserve_privacy(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    client, _session_local = env_setup
    headers = {"X-Device-Id": "dev-c2-err"}
    secret_note = "GHI_CHU_BI_MAT_888"
    secret_answer = "CAU_TRA_LOI_BI_MAT_999"

    # 1. /check gặp AIError -> trả verdict dự phòng HTTP 200, đoán kịch bản theo từ khóa, tự mở hồ sơ
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(ai_analyze.AIError(f"down {secret_note}")),
    )
    with caplog.at_level(logging.WARNING, logger="backend"):
        r_check_err = client.post(
            "/api/transfers/check",
            headers=headers,
            json={
                "amount": 45_000_000,
                "recipient_name": "TRAN VAN GIA",
                "recipient_account": "0000 1111 2222",
                "note": f"chuyen tien xac minh ho so {secret_note}",
            },
        )
    assert r_check_err.status_code == 200
    body_err = r_check_err.json()
    assert body_err["status"] == "verdict"
    assert body_err["verdict"]["fallback"] is True
    assert body_err["verdict"]["risk_level"] == "danger"
    assert body_err["verdict"]["scenario"]["id"] == "gia-danh-cong-an"
    assert body_err["verdict"]["request_screenshot"] is True
    assert body_err["verdict"]["case_id"] is not None
    assert "checkpoint=cp2" in caplog.text
    assert "type=hard_rules" in caplog.text
    assert secret_note not in caplog.text

    # 2. /check gặp AITimeout -> cũng trả verdict dự phòng HTTP 200
    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(ai_analyze.AITimeout("slow")),
    )
    r_check_to = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 10_000_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "0000 8888 9999",
            "note": "chuyen tien",
        },
    )
    assert r_check_to.status_code == 200
    assert r_check_to.json()["status"] == "verdict"
    assert r_check_to.json()["verdict"]["fallback"] is True
    assert r_check_to.json()["verdict"]["risk_level"] == "check"

    # 3. /answer gặp TimeoutError và URLError -> dùng luật dự phòng theo câu trả lời đã có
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
    tr_danger = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 8_000_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "0000 7777 8888",
            "note": "chuyen tien",
        },
    ).json()["transfer_id"]

    tr_safe = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 8_000_000,
            "recipient_name": "LE THI GIA",
            "recipient_account": "0000 7777 9999",
            "note": "gui tien cho me",
        },
    ).json()["transfer_id"]

    caplog.clear()
    monkeypatch.setattr(ai_llm, "chat", lambda *_a, **_k: (_ for _ in ()).throw(TimeoutError(secret_answer)))
    with caplog.at_level(logging.WARNING, logger="backend"):
        r_ans_danger = client.post(
            f"/api/transfers/{tr_danger}/answer",
            headers=headers,
            json={"answer": f"Họ dặn giữ bí mật và chuyển gấp {secret_answer}"},
        )
    assert r_ans_danger.status_code == 200
    assert r_ans_danger.json()["status"] == "verdict"
    assert r_ans_danger.json()["verdict"]["fallback"] is True
    assert r_ans_danger.json()["verdict"]["risk_level"] == "danger"
    assert "checkpoint=cp2" in caplog.text
    assert secret_answer not in caplog.text

    monkeypatch.setattr(
        ai_llm,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(urllib.error.URLError("down")),
    )
    r_ans_safe = client.post(
        f"/api/transfers/{tr_safe}/answer",
        headers=headers,
        json={"answer": "Người thân, tôi đã gọi điện xác nhận"},
    )
    assert r_ans_safe.status_code == 200
    assert r_ans_safe.json()["status"] == "verdict"
    assert r_ans_safe.json()["verdict"]["fallback"] is True
    assert r_ans_safe.json()["verdict"]["risk_level"] == "safe"
    assert r_ans_safe.json()["verdict"]["scenario"] is None
    assert r_ans_safe.json()["verdict"]["request_screenshot"] is False
    assert r_ans_safe.json()["verdict"]["case_id"] is None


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


@pytest.mark.parametrize("failure_mode", ["521", "522", "timeout"])
def test_transfer_primary_http_521_522_and_timeout_via_urlopen_triggers_fallback(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, failure_mode: str
) -> None:
    import io
    import urllib.request

    client, _session_local = env_setup
    headers = {"X-Device-Id": f"dev-c2-cf-{failure_mode}"}
    monkeypatch.setenv("LLM_BASE_URL", "https://trammay.xyz")
    monkeypatch.setenv("LLM_API_KEY", "test-key")

    def fake_urlopen(req, timeout=0):
        if failure_mode in ("521", "522"):
            raise urllib.error.HTTPError(
                req.full_url,
                int(failure_mode),
                "Cloudflare Error",
                {},
                io.BytesIO(b"<html>cloudflare error</html>"),
            )
        raise TimeoutError("upstream timeout")

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    with caplog.at_level(logging.WARNING, logger="backend"):
        res = client.post(
            "/api/transfers/check",
            headers=headers,
            json={
                "amount": 45_000_000,
                "recipient_name": "TRAN VAN GIA",
                "recipient_account": "0000 1111 2222",
                "note": "chuyen tien tam giu xac minh vu an",
            },
        )

    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "verdict"
    assert body["verdict"]["fallback"] is True
    assert body["verdict"]["risk_level"] == "danger"
    assert body["verdict"]["scenario"]["id"] == "gia-danh-cong-an"
    assert "checkpoint=cp2" in caplog.text
    assert "type=hard_rules" in caplog.text


def test_transfer_run_check_splits_system_prompt_and_compacts_schema(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.services.transfer_ai import run_transfer_check

    captured: list[dict[str, Any]] = []

    def fake_chat(
        prompt: str,
        image_bytes=None,
        model=None,
        timeout: float = 55,
        system_prompt: str | None = None,
        response_format: dict[str, Any] | None = None,
    ):
        captured.append({
            "prompt": prompt,
            "system_prompt": system_prompt,
            "response_format": response_format,
        })
        return (
            json.dumps(
                {
                    "status": "question",
                    "question_number": 1,
                    "question": "Bạn quen người nhận qua đâu?",
                    "suggested_answers": ["Người thân", "Mới quen qua mạng"],
                },
                ensure_ascii=False,
            ),
            {},
            0.1,
        )

    monkeypatch.setattr(ai_llm, "chat", fake_chat)

    out = run_transfer_check(
        amount=15_000_000,
        recipient_name="TRAN VAN A",
        recipient_account="0000 1111 2222",
        note="gui tien",
        rule_reasons=["Số tiền lớn"],
        qa_history=[],
    )
    assert out["status"] == "question"
    assert len(captured) == 1
    sys_prompt = captured[0]["system_prompt"] or ""
    assert sys_prompt
    assert "additionalProperties" not in sys_prompt
    assert "oneOf" not in sys_prompt
    assert "Dữ liệu giao dịch:" in captured[0]["prompt"]
    assert captured[0]["response_format"] == {"type": "json_object"}
