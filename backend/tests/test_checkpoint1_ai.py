"""Kiểm thử Checkpoint 1 nối ai/analyze.py, lưu ảnh có điều kiện, gộp phân tích và xử lý lỗi AI."""

from __future__ import annotations

import json
import logging
import time
from dataclasses import replace
from pathlib import Path
from typing import Any

import jsonschema
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze
from app import config, db, main
from app.models import CaseModel, EvidenceModel, list_evidences_for_case
from app.services import ai_bridge
from app.services.cases_service import build_case_summary, build_timeline, compute_max_amount, merge_analysis
from image_fixtures import make_jpeg, make_png

REPO_ROOT = config.REPO_ROOT
ANALYZE_SCHEMA = json.loads(
    (REPO_ROOT / "ai" / "schemas" / "analyze_evidence.schema.json").read_text(encoding="utf-8")
)

PNG_MAGIC_BYTES = make_png()
JPEG_MAGIC_BYTES = make_jpeg()


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_ai.db"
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
            llm_fallback_model="",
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
            yield test_client, test_session_local, upload_dir
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def _create_case(client: TestClient, device_id: str = "dev-real-ai") -> str:
    res = client.post(
        "/api/cases",
        headers={"X-Device-Id": device_id},
        json={"title": "Hồ sơ nối AI thật", "channel": "zalo"},
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_real_ai_path_text_and_image_with_case_summary(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local, upload_dir = env_setup
    device_id = "dev-real-1"
    case_id = _create_case(client, device_id)

    captured_calls: list[dict[str, Any]] = []
    ev1_payload = {
        "messages": [
            {
                "sender": "other",
                "text": "Số điện thoại của anh liên quan đường dây rửa tiền, gọi lại 0900 000 001 ngay.",
                "step_index": 1,
                "sent_at": "2026-11-25T09:00:00+07:00",
            }
        ],
        "entities": {
            "amounts": [15_000_000],
            "accounts": ["0000 1111 2222"],
            "links": ["http://bocongan-xacminh.example/khai-bao"],
            "phones": ["0900 000 001"],
        },
        "scenario": {
            "id": "gia-danh-cong-an",
            "name": "Tên giả model tự bịa",
            "confidence": 0.78,
        },
        "current_step": {"index": 1, "total": 99, "name": "Tên bước tự bịa"},
        "next_step_prediction": "Kẻ gian sẽ yêu cầu kết bạn Zalo gửi lệnh bắt giả.",
        "flagged_sentences": [
            {
                "quote": "Số điện thoại của anh liên quan đường dây rửa tiền",
                "tactic": "Gây hoảng sợ",
                "explanation": "Công an không thông báo điều tra qua tin nhắn.",
            }
        ],
        "risk_level": "check",
        "advice": ["Bình tĩnh xác minh tại công an phường."],
        "verification_question": "Anh công tác ở đơn vị nào để tôi đến trực tiếp?",
        "link_checks": [
            {
                "url": "http://bocongan-xacminh.example/khai-bao",
                "verdict": "dangerous",
                "reason": "Không phải tên miền .gov.vn.",
            }
        ],
    }
    ev2_payload = {
        "messages": [
            {
                "sender": "other",
                "text": "Tuyệt đối giữ bí mật, chuyển tạm 30.000.000đ để chứng minh trong sạch.",
                "step_index": 4,
                "sent_at": "2026-11-25T09:15:00+07:00",
            }
        ],
        "entities": {
            "amounts": [30_000_000],
            "accounts": ["000011112222"],
            "links": [],
            "phones": ["0900000001"],
        },
        "scenario": {
            "id": "gia-danh-cong-an",
            "name": "Giả danh công an điều tra",
            "confidence": 0.93,
        },
        "current_step": {"index": 4, "total": 5, "name": "Ignored"},
        "next_step_prediction": "Đối tượng sẽ giục chuyển tiền ngay lập tức.",
        "flagged_sentences": [
            {
                "quote": "Tuyệt đối giữ bí mật",
                "tactic": "Cô lập nạn nhân",
                "explanation": "Kẻ gian sợ người nhà ngăn cản.",
            }
        ],
        "risk_level": "danger",
        "advice": ["Tuyệt đối không chuyển tiền vào tài khoản chứng minh."],
        "verification_question": "Tôi cần giấy mời có dấu đỏ tại trụ sở.",
        "link_checks": [],
    }
    ev3_payload = {
        "messages": [
            {
                "sender": "me",
                "text": "Tôi sẽ ra công an phường hỏi trực tiếp.",
                "step_index": None,
                "sent_at": None,
            }
        ],
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
        "scenario": None,
        "current_step": None,
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": "safe",
        "advice": ["Chưa thấy rủi ro mới trong tin nhắn này."],
        "verification_question": None,
        "link_checks": [],
    }
    responses = [ev1_payload, ev2_payload, ev3_payload]

    def fake_chat(prompt: str, image_bytes: bytes | None = None, model: str | None = None, timeout: float = 55, **_kwargs: Any):
        captured_calls.append({"prompt": prompt, "image_bytes": image_bytes, "model": model, "timeout": timeout})
        idx = len(captured_calls) - 1
        return json.dumps(responses[idx], ensure_ascii=False), {"total_tokens": 100}, 0.2

    monkeypatch.setattr(ai_analyze, "chat", fake_chat)

    # 1. Bằng chứng chữ đầu tiên -> case_summary phải là "(chưa có)"
    res1 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Số điện thoại của anh liên quan đường dây rửa tiền, gọi lại 0900 000 001 ngay."},
    )
    assert res1.status_code == 200
    body1 = res1.json()
    jsonschema.validate(body1["evidence"]["analysis"], ANALYZE_SCHEMA)
    assert body1["evidence"]["analysis"]["scenario"]["name"] == "Giả danh công an điều tra"
    assert body1["evidence"]["analysis"]["current_step"]["total"] == 5
    assert "Tóm tắt hồ sơ trước đó: (chưa có)" in captured_calls[0]["prompt"]
    assert captured_calls[0]["image_bytes"] is None

    # 2. Bằng chứng ảnh PNG với store_image=true
    res2 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "image", "store_image": "true"},
        files={"file": ("evidence.png", PNG_MAGIC_BYTES, "image/png")},
    )
    assert res2.status_code == 200
    body2 = res2.json()
    assert captured_calls[1]["image_bytes"] == PNG_MAGIC_BYTES
    prompt2 = captured_calls[1]["prompt"]
    assert "Giả danh công an điều tra" in prompt2
    assert "Bước hiện tại: 1/5" in prompt2
    assert "0900 000 001" in prompt2
    assert "đường dây rửa tiền" in prompt2

    ev2 = body2["evidence"]
    assert ev2["image_stored"] is True
    assert ev2["preview"] and ev2["preview"].startswith("/api/uploads/")
    assert ev2["preview"].endswith(".png")
    # Loại trùng tài khoản và SĐT bỏ khoảng trắng khi gộp
    merged_entities = body2["case"]["analysis"]["entities"]
    assert merged_entities["accounts"] == ["0000 1111 2222"]
    assert merged_entities["phones"] == ["0900 000 001"]
    assert merged_entities["amounts"] == [15_000_000, 30_000_000]
    assert body2["case"]["risk_level"] == "danger"
    assert len(list(upload_dir.iterdir())) == 1

    # Đọc ảnh công khai và kiểm tra header bảo vệ MIME
    img_res = client.get(ev2["preview"])
    assert img_res.status_code == 200
    assert img_res.content == PNG_MAGIC_BYTES
    assert img_res.headers.get("x-content-type-options") == "nosniff"

    # 3. Bằng chứng ảnh JPEG với store_image=false -> không lưu thêm file
    res3 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "image", "store_image": "false"},
        files={"file": ("secret.jpg", JPEG_MAGIC_BYTES, "image/jpeg")},
    )
    assert res3.status_code == 200
    ev3 = res3.json()["evidence"]
    assert ev3["image_stored"] is False
    assert ev3["preview"] is None
    assert len(list(upload_dir.iterdir())) == 1
    assert res3.json()["case"]["risk_level"] == "danger"


def test_ai_error_returns_503_and_leaves_no_db_or_disk_garbage(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-ai-err"
    case_id = _create_case(client, device_id)
    secret_marker = "TIN_NHAN_BI_MAT_KHONG_DUOC_LOG"

    def raise_ai_error(**_kwargs: Any):
        raise ai_analyze.AIError(f"upstream failed with {secret_marker}")

    monkeypatch.setattr(ai_analyze, "analyze_evidence", raise_ai_error)

    with caplog.at_level(logging.INFO):
        res_img = client.post(
            f"/api/cases/{case_id}/evidence",
            headers={"X-Device-Id": device_id},
            data={"kind": "image", "store_image": "true"},
            files={"file": ("chat.png", PNG_MAGIC_BYTES, "image/png")},
        )
        res_txt = client.post(
            f"/api/cases/{case_id}/evidence",
            headers={"X-Device-Id": device_id},
            data={"kind": "text", "content": secret_marker},
        )

    assert res_img.status_code == 503
    assert res_img.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert res_txt.status_code == 503
    assert res_txt.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert secret_marker not in caplog.text

    # Không có file ảnh nào được lưu xuống đĩa
    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []

    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []
        case_row = session.get(CaseModel, case_id)
        assert case_row is not None
        assert case_row.analysis_json is None
        assert case_row.risk_level == "safe"


def test_ai_timeout_and_wait_for_deadline_return_504_with_no_garbage(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-ai-timeout"
    case_id = _create_case(client, device_id)

    # A. ai.analyze.analyze_evidence ném AITimeout
    def raise_ai_timeout(**_kwargs: Any):
        raise ai_analyze.AITimeout()

    monkeypatch.setattr(ai_analyze, "analyze_evidence", raise_ai_timeout)
    res1 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "image", "store_image": "true"},
        files={"file": ("slow.png", PNG_MAGIC_BYTES, "image/png")},
    )
    assert res1.status_code == 504
    assert res1.json()["error"]["code"] == "AI_TIMEOUT"

    # B. analyze_evidence chạy chậm hơn asyncio.wait_for deadline
    def slow_analyze(**_kwargs: Any):
        time.sleep(0.25)
        return {}

    monkeypatch.setattr(ai_analyze, "analyze_evidence", slow_analyze)
    monkeypatch.setattr(ai_bridge, "AI_TIMEOUT_SECONDS", 0.05)

    res2 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Nội dung gửi thử bị quá giờ"},
    )
    assert res2.status_code == 504
    assert res2.json()["error"]["code"] == "AI_TIMEOUT"

    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


def test_invalid_ai_output_returns_503_with_no_garbage(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-bad-schema"
    case_id = _create_case(client, device_id)

    monkeypatch.setattr(ai_analyze, "analyze_evidence", lambda **_kwargs: {"risk_level": "sai-kieu"})
    res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "image", "store_image": "true"},
        files={"file": ("chat.jpg", JPEG_MAGIC_BYTES, "image/jpeg")},
    )
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


def test_merge_analysis_case_summary_and_timeline_rules() -> None:
    # 1. Nâng mức rủi ro và giữ nguyên khi bằng chứng mới an toàn
    a1 = {
        "messages": [{"sender": "other", "text": "Tin 1", "step_index": 2, "sent_at": "09:00"}],
        "entities": {
            "amounts": [2_000_000],
            "accounts": ["0000 1111 2222"],
            "links": ["http://a.example"],
            "phones": ["0900 000 001"],
        },
        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an", "confidence": 0.8},
        "current_step": {"index": 2, "total": 5, "name": "Bước 2"},
        "next_step_prediction": "Dự đoán cũ",
        "flagged_sentences": [{"quote": "Tin 1", "tactic": "T1", "explanation": "E1"}],
        "risk_level": "check",
        "advice": ["Lời khuyên 1"],
        "verification_question": "Hỏi 1?",
        "link_checks": [{"url": "http://a.example", "verdict": "unknown", "reason": "Chưa rõ"}],
    }
    a2 = {
        "messages": [{"sender": "other", "text": "Tin 2", "step_index": 1, "sent_at": None}],
        "entities": {
            "amounts": [2_000_000, 10_000_000],
            "accounts": ["000011112222"],
            "links": ["http://a.example", "http://b.example"],
            "phones": ["0900000001"],
        },
        "scenario": {"id": "trung-thuong", "name": "Trúng thưởng", "confidence": 0.9},
        "current_step": None,
        "next_step_prediction": "Dự đoán mới",
        "flagged_sentences": [{"quote": "Tin 1", "tactic": "T1", "explanation": "E1"}],
        "risk_level": "danger",
        "advice": ["Lời khuyên 1", "Lời khuyên 2"],
        "verification_question": "Hỏi 2?",
        "link_checks": [{"url": "http://a.example", "verdict": "dangerous", "reason": "Giả mạo"}],
    }

    merged = merge_analysis(a1, a2)
    assert merged["risk_level"] == "danger"
    assert merged["scenario"]["id"] == "trung-thuong"
    # Đổi sang kịch bản khác không kế thừa nhầm current_step của kịch bản cũ
    assert merged["current_step"] is None
    assert merged["entities"]["amounts"] == [2_000_000, 10_000_000]
    assert merged["entities"]["accounts"] == ["0000 1111 2222"]
    assert merged["entities"]["phones"] == ["0900 000 001"]
    assert merged["entities"]["links"] == ["http://a.example", "http://b.example"]
    assert len(merged["flagged_sentences"]) == 1
    assert merged["link_checks"] == [
        {"url": "http://a.example", "verdict": "dangerous", "reason": "Giả mạo"}
    ]
    assert merged["advice"] == ["Lời khuyên 1", "Lời khuyên 2"]
    assert compute_max_amount(merged) == 10_000_000

    # Gặp thêm bằng chứng safe không làm tụt mức rủi ro
    a3_safe = {
        "messages": [{"sender": "me", "text": "Vâng", "step_index": None, "sent_at": None}],
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
        "scenario": None,
        "current_step": None,
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": "safe",
        "advice": ["Tin bình thường"],
        "verification_question": None,
        "link_checks": [],
    }
    merged_after_safe = merge_analysis(merged, a3_safe)
    assert merged_after_safe["risk_level"] == "danger"
    assert merged_after_safe["advice"] == ["Lời khuyên 1", "Lời khuyên 2"]

    # 2. build_timeline giữ nguyên step_index=None, sent_at và đánh dấu flagged theo quote
    ev_row1 = EvidenceModel(
        id="ev-1",
        case_id="case-x",
        kind="text",
        created_at="2026-11-25T10:00:00+07:00",
        preview=None,
        image_stored=False,
        file_path=None,
        analysis_json=json.dumps(a1, ensure_ascii=False),
    )
    ev_row2 = EvidenceModel(
        id="ev-2",
        case_id="case-x",
        kind="text",
        created_at="2026-11-25T10:00:00+07:00",
        preview=None,
        image_stored=False,
        file_path=None,
        analysis_json=json.dumps(a3_safe, ensure_ascii=False),
    )
    timeline = build_timeline([ev_row1, ev_row2])
    assert len(timeline) == 2
    assert timeline[0].evidence_id == "ev-1"
    assert timeline[0].sent_at == "09:00"
    assert timeline[0].step_index == 2
    assert timeline[0].flagged is True
    assert timeline[1].evidence_id == "ev-2"
    assert timeline[1].sent_at is None
    assert timeline[1].step_index is None
    assert timeline[1].flagged is False

    # 3. build_case_summary: hồ sơ rỗng -> None, hồ sơ có phân tích -> tóm tắt đầy đủ
    empty_case = CaseModel(
        id="case-empty",
        device_id="dev",
        title="Trống",
        channel="zalo",
        created_at="2026-11-25T10:00:00+07:00",
        updated_at="2026-11-25T10:00:00+07:00",
        risk_level="safe",
        reported=False,
        is_demo=False,
    )
    assert build_case_summary(empty_case, []) is None

    populated_case = CaseModel(
        id="case-pop",
        device_id="dev",
        title="Có dữ liệu",
        channel="zalo",
        created_at="2026-11-25T10:00:00+07:00",
        updated_at="2026-11-25T10:00:00+07:00",
        risk_level=merged["risk_level"],
        scenario_json=json.dumps(merged["scenario"], ensure_ascii=False),
        current_step_json=json.dumps(merged["current_step"], ensure_ascii=False),
        analysis_json=json.dumps(merged, ensure_ascii=False),
        max_amount=10_000_000,
        reported=False,
        is_demo=False,
    )
    summary = build_case_summary(populated_case, [ev_row1, ev_row2])
    assert summary is not None
    assert "Trúng thưởng" in summary
    assert "10.000.000đ" in summary
    assert "0900 000 001" in summary
    assert "Đối phương: Tin 1" in summary
    assert "Người dùng: Vâng" in summary


def test_preview_truncation_for_text_link_qr(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, _session_local, _upload_dir = env_setup
    device_id = "dev-preview"
    case_id = _create_case(client, device_id)

    monkeypatch.setattr(
        ai_analyze,
        "analyze_evidence",
        lambda **_kwargs: {
            "messages": [],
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

    long_text = "A" * 210
    res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": long_text},
    )
    assert res.status_code == 200
    ev = res.json()["evidence"]
    assert ev["image_stored"] is False
    assert ev["preview"] == "A" * 120


def test_cp1_fallback_model_on_primary_ai_error_and_timeout(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    client, _session_local, _upload_dir = env_setup
    device_id = "dev-cp1-fb"
    case_id = _create_case(client, device_id)
    secret_text = "NOI_DUNG_BI_MAT_CP1_FALLBACK"

    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            use_mock_ai=False,
            llm_model="ag/gemini-3.8-flash-low",
            llm_fallback_model="bedrock:us.amazon.nova-pro-v1:0",
        ),
    )

    nova_reply = {
        "messages": [
            {
                "sender": "other",
                "text": "Chuyển tiền vào tài khoản tạm giữ ngay.",
                "step_index": 3,
                "sent_at": None,
            }
        ],
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
        "scenario": {"id": "gia-danh-cong-an", "name": "Ignored", "confidence": 0.8},
        "current_step": {"index": 3, "total": 5, "name": "Ignored"},
        "next_step_prediction": "Ignored",
        "flagged_sentences": [
            {
                "quote": "Câu bịa bởi Nova Pro",
                "tactic": "Cô lập",
                "explanation": "Giải thích bịa",
            }
        ],
        "risk_level": "danger",
        "advice": ["Không chuyển tiền theo yêu cầu qua mạng."],
        "verification_question": "Anh công tác ở đơn vị nào?",
        "link_checks": [],
    }

    mode = "error"
    called_models: list[str | None] = []

    def fake_chat(prompt: str, image_bytes: bytes | None = None, model: str | None = None, timeout: float = 55, **_kwargs: Any):
        called_models.append(model)
        if model == "ag/gemini-3.8-flash-low":
            if mode == "timeout":
                raise TimeoutError(f"timeout {secret_text}")
            raise ai_analyze.AIError(f"primary failed {secret_text}")
        return json.dumps(nova_reply, ensure_ascii=False), {"total_tokens": 50}, 0.3

    monkeypatch.setattr(ai_analyze, "chat", fake_chat)

    with caplog.at_level(logging.WARNING):
        res1 = client.post(
            f"/api/cases/{case_id}/evidence",
            headers={"X-Device-Id": device_id},
            data={"kind": "text", "content": secret_text},
        )
    assert res1.status_code == 200
    body1 = res1.json()
    assert called_models == ["ag/gemini-3.8-flash-low", "bedrock:us.amazon.nova-pro-v1:0"]
    ev_analysis = body1["evidence"]["analysis"]
    assert ev_analysis["analysis_source"] == "fallback"
    assert ev_analysis["flagged_sentences"] == []
    assert ev_analysis["scenario"]["id"] == "gia-danh-cong-an"
    assert ev_analysis["current_step"]["index"] == 3
    assert ev_analysis["next_step_prediction"] is None
    assert ev_analysis["risk_level"] == "danger"
    assert ev_analysis["advice"] == ["Không chuyển tiền theo yêu cầu qua mạng."]
    assert body1["case"]["analysis"]["analysis_source"] == "fallback"
    assert "checkpoint=cp1" in caplog.text
    assert "type=fallback_model" in caplog.text
    assert secret_text not in caplog.text

    # Trường hợp model chính timeout (nếu dùng AITimeout từ analyze) -> vẫn thử fallback
    called_models.clear()
    mode = "timeout"
    res2 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Tin nhắn kiểm tra timeout"},
    )
    assert res2.status_code == 200
    assert called_models == ["ag/gemini-3.8-flash-low", "bedrock:us.amazon.nova-pro-v1:0"]
    assert res2.json()["evidence"]["analysis"]["analysis_source"] == "fallback"
    assert res2.json()["evidence"]["analysis"]["flagged_sentences"] == []


def test_cp1_both_primary_and_fallback_fail_keeps_503_and_504(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local, upload_dir = env_setup
    device_id = "dev-cp1-both-fail"
    case_id = _create_case(client, device_id)

    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            use_mock_ai=False,
            llm_model="ag/gemini-3.8-flash-low",
            llm_fallback_model="bedrock:us.amazon.nova-pro-v1:0",
        ),
    )

    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(ai_analyze.AIError("both down")),
    )
    res_503 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "image", "store_image": "true"},
        files={"file": ("chat.png", PNG_MAGIC_BYTES, "image/png")},
    )
    assert res_503.status_code == 503
    assert res_503.json()["error"]["code"] == "AI_UNAVAILABLE"

    monkeypatch.setattr(
        ai_analyze,
        "chat",
        lambda *_a, **_k: (_ for _ in ()).throw(TimeoutError("both slow")),
    )
    res_504 = client.post(
        f"/api/cases/{case_id}/evidence",
        headers={"X-Device-Id": device_id},
        data={"kind": "text", "content": "Tin nhắn lỗi timeout cả hai"},
    )
    assert res_504.status_code == 504
    assert res_504.json()["error"]["code"] == "AI_TIMEOUT"
    assert not upload_dir.exists() or list(upload_dir.iterdir()) == []
    with session_local() as session:
        assert list_evidences_for_case(session, case_id) == []


@pytest.mark.parametrize("failure_mode", ["521", "522", "timeout"])
def test_cp1_primary_http_521_522_and_timeout_fallback_via_urlopen(
    env_setup, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, failure_mode: str
) -> None:
    import io
    import urllib.error
    import urllib.request
    from ai import llm as ai_llm

    client, _session_local, _upload_dir = env_setup
    device_id = f"dev-cp1-cf-{failure_mode}"
    case_id = _create_case(client, device_id)

    monkeypatch.setenv("LLM_BASE_URL", "https://trammay.xyz")
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setattr(
        config,
        "settings",
        replace(
            config.settings,
            use_mock_ai=False,
            llm_model="ag/gemini-3.8-flash-low",
            llm_fallback_model="bedrock:us.amazon.nova-pro-v1:0",
        ),
    )

    nova_reply = {
        "messages": [
            {
                "sender": "other",
                "text": "Chuyển tiền tạm giữ ngay.",
                "step_index": 3,
                "sent_at": None,
            }
        ],
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
        "scenario": {"id": "gia-danh-cong-an", "name": "Ignored", "confidence": 0.8},
        "current_step": {"index": 3, "total": 5, "name": "Ignored"},
        "next_step_prediction": None,
        "flagged_sentences": [{"quote": "Câu bịa", "tactic": "Cô lập", "explanation": "x"}],
        "risk_level": "danger",
        "advice": ["Không chuyển tiền theo yêu cầu qua mạng."],
        "verification_question": "Anh công tác ở đơn vị nào?",
        "link_checks": [],
    }

    html_marker = f"CLOUDFLARE_HTML_{failure_mode}"

    def fake_urlopen(req, timeout=0):
        if failure_mode in ("521", "522"):
            raise urllib.error.HTTPError(
                req.full_url,
                int(failure_mode),
                "Cloudflare Error",
                {},
                io.BytesIO(f"<html>{html_marker}</html>".encode()),
            )
        raise TimeoutError("upstream read timed out")

    class FakeBedrock:
        def converse(self, **_kwargs):
            return {
                "output": {"message": {"content": [{"text": json.dumps(nova_reply, ensure_ascii=False)}]}},
                "usage": {"inputTokens": 12, "outputTokens": 24, "totalTokens": 36},
            }

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(ai_llm, "_bedrock_client", lambda _region, _timeout: FakeBedrock())

    with caplog.at_level(logging.WARNING):
        res = client.post(
            f"/api/cases/{case_id}/evidence",
            headers={"X-Device-Id": device_id},
            data={"kind": "text", "content": "Anh chuyển gấp tiền xác minh ngay."},
        )

    assert res.status_code == 200
    analysis = res.json()["evidence"]["analysis"]
    assert analysis["analysis_source"] == "fallback"
    assert analysis["flagged_sentences"] == []
    assert analysis["next_step_prediction"] is None
    assert analysis["risk_level"] == "danger"
    assert "checkpoint=cp1" in caplog.text
    assert "type=fallback_model" in caplog.text
    assert html_marker not in caplog.text

