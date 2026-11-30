"""Kiểm thử bộ đếm metrics trong bộ nhớ và endpoint GET /api/ops/metrics."""

from __future__ import annotations

import json
import threading
import time
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from ai import analyze as ai_analyze, llm as ai_llm
from app import config, db, main
from app.models import TransferModel
from app.seed import seed_demo_data
from app.services import ai_bridge
from app.services.metrics import AIMetricsCollector, ai_metrics


def _build_test_client(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    *,
    use_mock_ai: bool,
):
    db_file = tmp_path / "metrics_test.db"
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
            use_mock_ai=use_mock_ai,
            upload_dir=str(upload_dir),
            frontend_url="http://localhost:5173",
            llm_api_key="test-key",
            llm_base_url="https://llm.example",
            llm_model="test-model",
            llm_fallback_model="fallback-model",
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

    return test_engine, test_session_local


def test_metrics_collector_empty_and_percentiles() -> None:
    collector = AIMetricsCollector()
    empty = collector.snapshot()
    assert empty["total_ai_calls"] == 0
    assert empty["error_or_timeout_rate"] == 0.0
    assert empty["fallback_rate"] == 0.0
    assert empty["latency_p50_seconds"] is None
    assert empty["latency_p95_seconds"] is None
    assert empty["latency_sample_count"] == 0
    assert empty["started_at"].endswith("+07:00")

    # 100 mẫu đều từ 1.0s đến 100.0s -> P50 = 50.5s, P95 = 95.05s
    for i in range(1, 101):
        collector.record(
            checkpoint="cp1",
            source="primary",
            status="ok",
            duration_ms=float(i * 1000),
        )
    snap = collector.snapshot()
    assert snap["total_ai_calls"] == 100
    assert snap["latency_sample_count"] == 100
    assert snap["latency_p50_seconds"] == 50.5
    assert snap["latency_p95_seconds"] == 95.05


def test_metrics_collector_ring_buffer_200_samples() -> None:
    collector = AIMetricsCollector()
    for _ in range(50):
        collector.record(checkpoint="cp1", source="primary", status="ok", duration_ms=10_000.0)
    for _ in range(200):
        collector.record(checkpoint="cp2", source="primary", status="ok", duration_ms=500.0)

    snap = collector.snapshot()
    assert snap["total_ai_calls"] == 250
    assert snap["latency_sample_count"] == 200
    assert snap["latency_p50_seconds"] == 0.5
    assert snap["latency_p95_seconds"] == 0.5
    assert snap["by_checkpoint"]["cp1"]["total_calls"] == 50
    assert snap["by_checkpoint"]["cp2"]["total_calls"] == 200


def test_metrics_collector_rates_and_thread_safety() -> None:
    collector = AIMetricsCollector()
    errors: list[Exception] = []

    def _worker(idx: int) -> None:
        try:
            for step in range(50):
                mod = (idx + step) % 5
                if mod == 0:
                    source, status = "fallback", "timeout"
                elif mod == 1:
                    source, status = "fallback", "error"
                else:
                    source, status = "primary", "ok"
                collector.record(
                    checkpoint=("cp1", "cp2", "cp3")[(idx + step) % 3],
                    source=source,  # type: ignore[arg-type]
                    status=status,  # type: ignore[arg-type]
                    duration_ms=1200.0,
                )
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=_worker, args=(i,)) for i in range(10)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert not errors
    snap = collector.snapshot()
    assert snap["total_ai_calls"] == 500
    assert snap["latency_sample_count"] == 200
    assert snap["error_or_timeout_rate"] == 0.4
    assert snap["fallback_rate"] == 0.4


def test_ops_metrics_endpoint_initial_mock_and_db_counters(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    test_engine, test_session_local = _build_test_client(
        tmp_path, monkeypatch, use_mock_ai=True
    )
    try:
        with TestClient(main.app) as client:
            # Công khai, không cần X-Device-Id
            initial = client.get("/api/ops/metrics")
            assert initial.status_code == 200
            body0 = initial.json()
            assert body0["total_ai_calls"] == 0
            assert body0["error_or_timeout_rate"] == 0.0
            assert body0["fallback_rate"] == 0.0
            assert body0["latency_p50_seconds"] is None
            assert body0["latency_p95_seconds"] is None
            assert body0["latency_sample_count"] == 0
            assert body0["real_cases_count"] == 0
            assert body0["delayed_transfers_cancelled_count"] == 0

            headers = {"X-Device-Id": "dev-metrics-mock"}

            # Giao dịch nhỏ tới tài khoản quen đi thẳng không gọi AI -> không tăng total_ai_calls
            pass_res = client.post(
                "/api/transfers/check",
                headers=headers,
                json={
                    "amount": 100_000,
                    "recipient_name": "Tap hoa",
                    "recipient_account": "0900 000 002",
                    "note": "Mua do",
                },
            )
            assert pass_res.status_code == 200
            assert pass_res.json()["status"] == "pass"
            pass_id = pass_res.json()["transfer_id"]
            assert client.get("/api/ops/metrics").json()["total_ai_calls"] == 0

            # Hủy giao dịch thường (không hẹn chuyển chậm) không tính vào chuyển chậm hủy kịp
            assert (
                client.post(
                    f"/api/transfers/{pass_id}/outcome",
                    headers=headers,
                    json={"outcome": "cancelled"},
                ).status_code
                == 200
            )
            assert client.get("/api/ops/metrics").json()["delayed_transfers_cancelled_count"] == 0

            # Tạo hồ sơ thật + thêm bằng chứng CP1 + report CP3
            case_id = client.post(
                "/api/cases",
                headers=headers,
                json={"title": "Tai khoan la", "channel": "zalo"},
            ).json()["id"]
            assert (
                client.post(
                    f"/api/cases/{case_id}/evidence",
                    headers=headers,
                    data={"kind": "text", "content": "Chuyen 5 trieu vao tai khoan 888877776666"},
                ).status_code
                == 200
            )
            assert (
                client.post(
                    f"/api/cases/{case_id}/report",
                    headers=headers,
                    json={"lost_amount": 5_000_000},
                ).status_code
                == 200
            )

            # CP2 rủi ro (check + answer) và chuyển chậm rồi hủy kịp
            tr_start = client.post(
                "/api/transfers/check",
                headers=headers,
                json={
                    "amount": 25_000_000,
                    "recipient_name": "NGUYEN VAN LA",
                    "recipient_account": "8888 7777 6666",
                    "note": "Chuyen tien gap",
                },
            ).json()
            tr_id = tr_start["transfer_id"]
            assert (
                client.post(
                    f"/api/transfers/{tr_id}/answer",
                    headers=headers,
                    json={"answer": "Chi quen qua mang"},
                ).status_code
                == 200
            )
            assert (
                client.post(
                    f"/api/transfers/{tr_id}/outcome",
                    headers=headers,
                    json={"outcome": "scheduled"},
                ).status_code
                == 200
            )
            assert (
                client.post(
                    f"/api/transfers/{tr_id}/outcome",
                    headers=headers,
                    json={"outcome": "cancelled"},
                ).status_code
                == 200
            )

            # Thêm 1 giao dịch chuyển chậm đã gửi thành công (không phải cancelled)
            with test_session_local() as session:
                session.add(
                    TransferModel(
                        id="tr-sent-delayed",
                        device_id="dev-metrics-mock",
                        amount=10_000_000,
                        recipient_name="A",
                        recipient_account="7777 6666 5555",
                        note="",
                        status="verdict",
                        outcome="sent",
                        scheduled_at="2026-11-30T10:00:00+07:00",
                        created_at="2026-11-30T09:45:00+07:00",
                    )
                )
                session.commit()

            after = client.get("/api/ops/metrics").json()
            assert after["total_ai_calls"] == 4
            assert after["by_checkpoint"]["cp1"]["mock_calls"] == 1
            assert after["by_checkpoint"]["cp2"]["mock_calls"] == 2
            assert after["by_checkpoint"]["cp3"]["mock_calls"] == 1
            assert after["latency_sample_count"] == 4
            assert after["latency_p50_seconds"] is not None
            assert after["latency_p95_seconds"] is not None
            assert after["real_cases_count"] == 1
            assert after["delayed_transfers_cancelled_count"] == 1
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def _valid_cp1_result(*, source: str) -> dict[str, Any]:
    return {
        "messages": [{"sender": "other", "text": "Chuyển tiền ngay."}],
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
        "scenario": None,
        "current_step": None,
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": "check",
        "advice": ["Kiểm tra lại trước khi chuyển."],
        "verification_question": "Anh là ai?",
        "link_checks": [],
        "analysis_source": source,
    }


def test_ops_metrics_real_ai_cp1_cp2_cp3_sources_errors_and_timeouts(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    test_engine, _session_local = _build_test_client(
        tmp_path, monkeypatch, use_mock_ai=False
    )
    try:
        with TestClient(main.app) as client:
            headers = {"X-Device-Id": "dev-metrics-real"}
            case_id = client.post(
                "/api/cases",
                headers=headers,
                json={"title": "Kiem thu AI that", "channel": "zalo"},
            ).json()["id"]

            # 1. CP1 primary ok
            monkeypatch.setattr(
                ai_analyze,
                "analyze_evidence",
                lambda **_kw: _valid_cp1_result(source="primary"),
            )
            assert (
                client.post(
                    f"/api/cases/{case_id}/evidence",
                    headers=headers,
                    data={"kind": "text", "content": "Lan 1"},
                ).status_code
                == 200
            )

            # 2. CP1 fallback ok
            monkeypatch.setattr(
                ai_analyze,
                "analyze_evidence",
                lambda **_kw: _valid_cp1_result(source="fallback"),
            )
            assert (
                client.post(
                    f"/api/cases/{case_id}/evidence",
                    headers=headers,
                    data={"kind": "text", "content": "Lan 2"},
                ).status_code
                == 200
            )

            # 3. CP1 async deadline timeout (chỉ ghi đúng 1 lần dù thread hoàn thành sau)
            monkeypatch.setattr(ai_bridge, "AI_TIMEOUT_SECONDS", 0.05)

            def _slow_cp1(**_kw):
                time.sleep(0.15)
                return _valid_cp1_result(source="primary")

            monkeypatch.setattr(ai_analyze, "analyze_evidence", _slow_cp1)
            assert (
                client.post(
                    f"/api/cases/{case_id}/evidence",
                    headers=headers,
                    data={"kind": "text", "content": "Lan 3 timeout"},
                ).status_code
                == 504
            )
            time.sleep(0.15)

            # 4. CP2 primary ok -> 5. CP2 lỗi rơi về fallback
            monkeypatch.setattr(
                ai_llm,
                "chat",
                lambda *_a, **_k: (
                    json.dumps(
                        {
                            "status": "question",
                            "question_number": 1,
                            "question": "Bạn quen người nhận như thế nào?",
                            "suggested_answers": ["Người thân", "Mới quen qua mạng"],
                        },
                        ensure_ascii=False,
                    ),
                    {},
                    0.2,
                ),
            )
            tr = client.post(
                "/api/transfers/check",
                headers=headers,
                json={
                    "amount": 20_000_000,
                    "recipient_name": "NGUYEN VAN B",
                    "recipient_account": "4444 5555 6666",
                    "note": "Chuyen tien",
                },
            )
            assert tr.status_code == 200
            tr_id = tr.json()["transfer_id"]

            def _fail_chat(*_a: Any, **_k: Any):
                raise ai_llm.LLMError("Model busy")

            monkeypatch.setattr(ai_llm, "chat", _fail_chat)
            tr_ans = client.post(
                f"/api/transfers/{tr_id}/answer",
                headers=headers,
                json={"answer": "Moi quen qua mang"},
            )
            assert tr_ans.status_code == 200
            assert tr_ans.json()["verdict"]["fallback"] is True

            # 6. CP3 primary ok -> 7. CP3 timeout rơi về mẫu cố định
            monkeypatch.setattr(
                ai_llm,
                "chat",
                lambda *_a, **_k: (
                    json.dumps(
                        {"narrative": "Dien bien ro rang.", "ops_summary": "Tom tat ngan."},
                        ensure_ascii=False,
                    ),
                    {},
                    0.2,
                ),
            )
            rep_ok = client.post(f"/api/cases/{case_id}/report", headers=headers, json={})
            assert rep_ok.status_code == 200
            assert rep_ok.json()["fallback"] is False

            def _timeout_chat(*_a: Any, **_k: Any):
                raise TimeoutError("Timed out")

            monkeypatch.setattr(ai_llm, "chat", _timeout_chat)
            rep_to = client.post(f"/api/cases/{case_id}/report", headers=headers, json={})
            assert rep_to.status_code == 200
            assert rep_to.json()["fallback"] is True

            snap = client.get("/api/ops/metrics").json()
            assert snap["total_ai_calls"] == 7
            # 3 timeout/error: CP1 timeout + CP2 error + CP3 timeout -> 3/7
            assert snap["error_or_timeout_rate"] == round(3 / 7, 4)
            # 3 fallback: CP1 fallback + CP2 fallback + CP3 fallback -> 3/7
            assert snap["fallback_rate"] == round(3 / 7, 4)
            assert snap["by_checkpoint"]["cp1"] == {
                "total_calls": 3,
                "ok_calls": 2,
                "timeout_calls": 1,
                "error_calls": 0,
                "fallback_calls": 1,
                "mock_calls": 0,
            }
            assert snap["by_checkpoint"]["cp2"] == {
                "total_calls": 2,
                "ok_calls": 1,
                "timeout_calls": 0,
                "error_calls": 1,
                "fallback_calls": 1,
                "mock_calls": 0,
            }
            assert snap["by_checkpoint"]["cp3"] == {
                "total_calls": 2,
                "ok_calls": 1,
                "timeout_calls": 1,
                "error_calls": 0,
                "fallback_calls": 1,
                "mock_calls": 0,
            }
            assert ai_metrics.snapshot()["total_ai_calls"] == 7
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()
