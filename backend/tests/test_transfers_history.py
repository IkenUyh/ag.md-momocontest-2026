"""Kiểm thử danh sách lịch sử giao dịch, lưu outcome, cách ly thiết bị và migration cột outcome."""

from __future__ import annotations

import json
import time
from dataclasses import replace
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, inspect, text
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.models import TransferModel, settle_due_transfers
from app.routers import transfers as transfers_router
from app.time_utils import format_iso_vn, now_vn


@pytest.fixture()
def env_setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_transfers_history.db"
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
            delayed_transfer_settle_interval_seconds=3600,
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


def test_list_transfers_requires_device_id_and_starts_empty(env_setup) -> None:
    client, _ = env_setup

    missing = client.get("/api/transfers")
    assert missing.status_code == 400
    assert missing.json()["error"]["code"] == "MISSING_DEVICE_ID"

    empty = client.get("/api/transfers", headers={"X-Device-Id": "dev-empty"})
    assert empty.status_code == 200
    assert empty.json() == {"items": [], "next_cursor": None}


def test_list_transfers_fields_masking_and_device_isolation(env_setup) -> None:
    client, _session_local = env_setup
    dev_a = {"X-Device-Id": "dev-a"}
    dev_b = {"X-Device-Id": "dev-b"}

    # 1. Giao dịch pass (nhỏ hơn ngưỡng 5 triệu)
    r_pass = client.post(
        "/api/transfers/check",
        headers=dev_a,
        json={
            "amount": 150_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "Tien hang",
        },
    ).json()
    assert r_pass["status"] == "pass"

    # 2. Giao dịch đang hỏi (asking)
    r_ask = client.post(
        "/api/transfers/check",
        headers=dev_a,
        json={
            "amount": 10_000_000,
            "recipient_name": "NGUYEN VAN GIA",
            "recipient_account": "0000 8888 9999",
            "note": "chuyen tien",
        },
    ).json()
    assert r_ask["status"] == "question"

    # 3. Giao dịch có verdict danger + case_id (mock AI hỏi 2 câu rồi kết luận)
    r_verdict_start = client.post(
        "/api/transfers/check",
        headers=dev_a,
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "chuyen tien xac minh ho so",
        },
    ).json()
    q2 = client.post(
        f"/api/transfers/{r_verdict_start['transfer_id']}/answer",
        headers=dev_a,
        json={"answer": "Chỉ quen qua mạng"},
    ).json()
    assert q2["status"] == "question"
    verdict_res = client.post(
        f"/api/transfers/{r_verdict_start['transfer_id']}/answer",
        headers=dev_a,
        json={"answer": "Có, dặn giữ bí mật"},
    ).json()
    assert verdict_res["status"] == "verdict"
    opened_case_id = verdict_res["verdict"]["case_id"]
    assert opened_case_id is not None

    # Giao dịch của thiết bị khác (dev-b) không được lẫn sang dev-a
    r_other = client.post(
        "/api/transfers/check",
        headers=dev_b,
        json={
            "amount": 200_000,
            "recipient_name": "KHACH THIET BI B",
            "recipient_account": "0900 000 002",
            "note": "rieng tu",
        },
    ).json()
    assert r_other["status"] == "pass"

    list_a = client.get("/api/transfers", headers=dev_a)
    assert list_a.status_code == 200
    items_a = list_a.json()["items"]
    assert len(items_a) == 3

    by_id = {item["id"]: item for item in items_a}
    assert r_other["transfer_id"] not in by_id

    pass_item = by_id[r_pass["transfer_id"]]
    assert pass_item["recipient_account"] == "******0002"
    assert pass_item["status"] == "pass"
    assert pass_item["risk_level"] is None
    assert pass_item["scenario"] is None
    assert pass_item["case_id"] is None
    assert pass_item["outcome"] is None

    ask_item = by_id[r_ask["transfer_id"]]
    assert ask_item["recipient_account"] == "******9999"
    assert ask_item["status"] == "asking"
    assert ask_item["risk_level"] is None
    assert ask_item["outcome"] is None

    verdict_item = by_id[r_verdict_start["transfer_id"]]
    assert verdict_item["recipient_account"] == "******2222"
    assert "0000 1111 2222" not in json.dumps(verdict_item)
    assert verdict_item["status"] == "verdict"
    assert verdict_item["risk_level"] == "danger"
    assert verdict_item["scenario"] is not None
    assert verdict_item["scenario"]["id"] == "gia-danh-cong-an"
    assert verdict_item["case_id"] == opened_case_id
    assert verdict_item["outcome"] is None

    # Thiết bị B chỉ thấy giao dịch của B
    list_b = client.get("/api/transfers", headers=dev_b).json()["items"]
    assert [item["id"] for item in list_b] == [r_other["transfer_id"]]


def test_list_transfers_ordering_and_cursor_pagination(env_setup) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-page"}

    with session_local() as session:
        rows = [
            TransferModel(
                id="tr-1",
                device_id="dev-page",
                amount=100_000,
                recipient_name="A",
                recipient_account="0000 0000 0001",
                note="",
                status="pass",
                created_at="2026-11-28T10:00:00+07:00",
            ),
            TransferModel(
                id="tr-2",
                device_id="dev-page",
                amount=200_000,
                recipient_name="B",
                recipient_account="0000 0000 0002",
                note="",
                status="pass",
                created_at="2026-11-28T11:00:00+07:00",
            ),
            # Cùng created_at với tr-2 để kiểm tra thứ tự phụ id DESC
            TransferModel(
                id="tr-3",
                device_id="dev-page",
                amount=300_000,
                recipient_name="C",
                recipient_account="0000 0000 0003",
                note="",
                status="pass",
                created_at="2026-11-28T11:00:00+07:00",
            ),
            TransferModel(
                id="tr-4",
                device_id="dev-page",
                amount=400_000,
                recipient_name="D",
                recipient_account="0000 0000 0004",
                note="",
                status="pass",
                created_at="2026-11-28T12:00:00+07:00",
            ),
            TransferModel(
                id="tr-5",
                device_id="dev-page",
                amount=500_000,
                recipient_name="E",
                recipient_account="0000 0000 0005",
                note="",
                status="pass",
                created_at="2026-11-28T13:00:00+07:00",
            ),
        ]
        session.add_all(rows)
        session.commit()

    p1 = client.get("/api/transfers?limit=2", headers=headers).json()
    assert [i["id"] for i in p1["items"]] == ["tr-5", "tr-4"]
    assert p1["next_cursor"] is not None

    p2 = client.get(f"/api/transfers?limit=2&cursor={p1['next_cursor']}", headers=headers).json()
    assert [i["id"] for i in p2["items"]] == ["tr-3", "tr-2"]
    assert p2["next_cursor"] is not None

    p3 = client.get(f"/api/transfers?limit=2&cursor={p2['next_cursor']}", headers=headers).json()
    assert [i["id"] for i in p3["items"]] == ["tr-1"]
    assert p3["next_cursor"] is None

    bad_cursor = client.get("/api/transfers?cursor=khong-hop-le", headers=headers)
    assert bad_cursor.status_code == 422
    assert bad_cursor.json()["error"]["code"] == "VALIDATION_ERROR"

    bad_limit = client.get("/api/transfers?limit=101", headers=headers)
    assert bad_limit.status_code == 422
    assert bad_limit.json()["error"]["code"] == "VALIDATION_ERROR"


def test_record_transfer_outcome_and_isolation(env_setup) -> None:
    client, _ = env_setup
    dev_a = {"X-Device-Id": "dev-out-a"}
    dev_b = {"X-Device-Id": "dev-out-b"}

    tr_pass = client.post(
        "/api/transfers/check",
        headers=dev_a,
        json={
            "amount": 150_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "mua do",
        },
    ).json()["transfer_id"]

    res_sent = client.post(
        f"/api/transfers/{tr_pass}/outcome",
        headers=dev_a,
        json={"outcome": "sent"},
    )
    assert res_sent.status_code == 200
    assert res_sent.json()["id"] == tr_pass
    assert res_sent.json()["outcome"] == "sent"

    # Thiết bị khác không được ghi hoặc xem giao dịch của dev-a
    res_cross = client.post(
        f"/api/transfers/{tr_pass}/outcome",
        headers=dev_b,
        json={"outcome": "cancelled"},
    )
    assert res_cross.status_code == 404
    assert res_cross.json()["error"]["code"] == "TRANSFER_NOT_FOUND"

    # Ghi đè idempotent hoặc cập nhật quyết định đều giữ dữ liệu đúng trên danh sách
    res_cancel = client.post(
        f"/api/transfers/{tr_pass}/outcome",
        headers=dev_a,
        json={"outcome": "cancelled"},
    )
    assert res_cancel.status_code == 200
    assert res_cancel.json()["outcome"] == "cancelled"

    listed = client.get("/api/transfers", headers=dev_a).json()["items"]
    assert listed[0]["outcome"] == "cancelled"

    not_found = client.post(
        "/api/transfers/tr-khong-co/outcome",
        headers=dev_a,
        json={"outcome": "sent"},
    )
    assert not_found.status_code == 404
    assert not_found.json()["error"]["code"] == "TRANSFER_NOT_FOUND"

    bad_outcome = client.post(
        f"/api/transfers/{tr_pass}/outcome",
        headers=dev_a,
        json={"outcome": "blocked"},
    )
    assert bad_outcome.status_code == 422
    assert bad_outcome.json()["error"]["code"] == "VALIDATION_ERROR"


def test_init_db_adds_outcome_column_for_legacy_transfers_table(tmp_path: Path) -> None:
    legacy_db = tmp_path / "legacy.db"
    test_engine = db.build_engine(f"sqlite:///{legacy_db}")

    try:
        # Tạo bảng transfers kiểu cũ thiếu cột outcome và chèn một dòng dữ liệu cũ
        with test_engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE TABLE transfers (
                        id VARCHAR(64) PRIMARY KEY,
                        device_id VARCHAR(128) NOT NULL,
                        case_id VARCHAR(64),
                        amount BIGINT NOT NULL,
                        recipient_name VARCHAR(200) NOT NULL,
                        recipient_account VARCHAR(100) NOT NULL,
                        note TEXT NOT NULL,
                        status VARCHAR(32) NOT NULL,
                        verdict_json TEXT,
                        created_at VARCHAR(40) NOT NULL
                    )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    INSERT INTO transfers (
                        id, device_id, case_id, amount, recipient_name,
                        recipient_account, note, status, verdict_json, created_at
                    ) VALUES (
                        'tr-legacy-1', 'dev-legacy', NULL, 250000, 'CO GIA',
                        '0900 000 002', '', 'pass', NULL, '2026-11-27T09:00:00+07:00'
                    )
                    """
                )
            )

        db.init_db(test_engine)
        # Gọi lại lần 2 để chắc chắn migration an toàn khi chạy lặp
        db.init_db(test_engine)

        cols = {col["name"] for col in inspect(test_engine).get_columns("transfers")}
        assert "outcome" in cols
        assert "scheduled_at" in cols

        Session = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)
        with Session() as session:
            row = session.get(TransferModel, "tr-legacy-1")
            assert row is not None
            assert row.amount == 250_000
            assert row.outcome is None
    finally:
        test_engine.dispose()


def _new_pass_transfer(client: TestClient, headers: dict[str, str]) -> str:
    return client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 150_000,
            "recipient_name": "Tạp hóa Cô Giả",
            "recipient_account": "0900 000 002",
            "note": "mua do",
        },
    ).json()["transfer_id"]


def _move_schedule_to_past(session_local, transfer_id: str) -> None:
    with session_local() as session:
        row = session.get(TransferModel, transfer_id)
        assert row is not None
        row.scheduled_at = "2026-01-01T00:00:00+07:00"
        session.commit()


def test_delayed_transfer_can_be_cancelled_while_waiting(env_setup) -> None:
    client, _ = env_setup
    headers = {"X-Device-Id": "dev-delay-a"}
    tr = _new_pass_transfer(client, headers)

    res = client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"})
    assert res.status_code == 200
    body = res.json()
    assert body["outcome"] == "scheduled"
    due = datetime.fromisoformat(body["scheduled_at"])
    wait = (due - datetime.now(due.tzinfo)).total_seconds()
    assert config.settings.delayed_transfer_seconds - 5 <= wait <= config.settings.delayed_transfer_seconds

    # Gửi lại "scheduled" không dời giờ hẹn
    again = client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"})
    assert again.json()["scheduled_at"] == body["scheduled_at"]

    listed = client.get("/api/transfers", headers=headers).json()["items"]
    assert listed[0]["outcome"] == "scheduled"

    cancel = client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "cancelled"})
    assert cancel.status_code == 200
    assert cancel.json()["outcome"] == "cancelled"


def test_delayed_transfer_settles_as_sent_after_wait(env_setup) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-delay-b"}
    tr = _new_pass_transfer(client, headers)
    client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"})
    _move_schedule_to_past(session_local, tr)

    listed = client.get("/api/transfers", headers=headers).json()["items"]
    assert listed[0]["outcome"] == "sent"

    late_cancel = client.post(
        f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "cancelled"}
    )
    assert late_cancel.status_code == 409
    assert late_cancel.json()["error"]["code"] == "TRANSFER_ALREADY_SENT"


def test_delayed_transfer_send_now_records_time(env_setup) -> None:
    client, _ = env_setup
    headers = {"X-Device-Id": "dev-delay-c"}
    tr = _new_pass_transfer(client, headers)
    scheduled = client.post(
        f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"}
    ).json()
    sent = client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "sent"})
    assert sent.status_code == 200
    assert sent.json()["outcome"] == "sent"
    assert sent.json()["scheduled_at"] < scheduled["scheduled_at"]


def test_settle_due_transfers_updates_only_overdue_scheduled(env_setup) -> None:
    _client, session_local = env_setup
    now = now_vn()
    past_ts = format_iso_vn(now - timedelta(minutes=5))
    future_ts = format_iso_vn(now + timedelta(minutes=10))
    created_ts = format_iso_vn(now - timedelta(minutes=20))

    with session_local() as session:
        session.add_all(
            [
                TransferModel(
                    id="tr-overdue",
                    device_id="dev-settle",
                    amount=100_000,
                    recipient_name="A",
                    recipient_account="0000 0000 0001",
                    note="",
                    status="pass",
                    outcome="scheduled",
                    scheduled_at=past_ts,
                    created_at=created_ts,
                ),
                TransferModel(
                    id="tr-future",
                    device_id="dev-settle",
                    amount=200_000,
                    recipient_name="B",
                    recipient_account="0000 0000 0002",
                    note="",
                    status="pass",
                    outcome="scheduled",
                    scheduled_at=future_ts,
                    created_at=created_ts,
                ),
                TransferModel(
                    id="tr-cancelled",
                    device_id="dev-settle",
                    amount=300_000,
                    recipient_name="C",
                    recipient_account="0000 0000 0003",
                    note="",
                    status="pass",
                    outcome="cancelled",
                    scheduled_at=past_ts,
                    created_at=created_ts,
                ),
                TransferModel(
                    id="tr-plain",
                    device_id="dev-settle",
                    amount=400_000,
                    recipient_name="D",
                    recipient_account="0000 0000 0004",
                    note="",
                    status="pass",
                    outcome=None,
                    scheduled_at=None,
                    created_at=created_ts,
                ),
            ]
        )
        session.commit()

    with session_local() as session:
        assert settle_due_transfers(session) == 1

    with session_local() as session:
        assert session.get(TransferModel, "tr-overdue").outcome == "sent"
        assert session.get(TransferModel, "tr-future").outcome == "scheduled"
        assert session.get(TransferModel, "tr-cancelled").outcome == "cancelled"
        assert session.get(TransferModel, "tr-plain").outcome is None
        assert settle_due_transfers(session) == 0


def test_list_transfers_is_read_only_without_writes_or_commits(env_setup) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-readonly-get"}
    tr = _new_pass_transfer(client, headers)
    client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"})
    _move_schedule_to_past(session_local, tr)

    engine = session_local.kw["bind"]
    executed_sql: list[str] = []
    commits = 0

    def _on_execute(_conn, _cursor, statement, _parameters, _context, _executemany) -> None:
        executed_sql.append(statement)

    def _on_commit(_conn) -> None:
        nonlocal commits
        commits += 1

    event.listen(engine, "before_cursor_execute", _on_execute)
    event.listen(engine, "commit", _on_commit)
    try:
        res = client.get("/api/transfers", headers=headers)
    finally:
        event.remove(engine, "before_cursor_execute", _on_execute)
        event.remove(engine, "commit", _on_commit)

    assert res.status_code == 200
    assert res.json()["items"][0]["outcome"] == "sent"
    assert commits == 0
    assert executed_sql
    assert all(stmt.lstrip().upper().startswith("SELECT") for stmt in executed_sql)

    with session_local() as session:
        row = session.get(TransferModel, tr)
        assert row is not None
        assert row.outcome == "scheduled"


def test_cancel_after_background_settle_returns_409(env_setup) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-bg-settled"}
    tr = _new_pass_transfer(client, headers)
    client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"})
    _move_schedule_to_past(session_local, tr)

    assert main._run_settle_due_transfers_once() == 1

    with session_local() as session:
        row = session.get(TransferModel, tr)
        assert row is not None
        assert row.outcome == "sent"

    cancel_res = client.post(
        f"/api/transfers/{tr}/outcome",
        headers=headers,
        json={"outcome": "cancelled"},
    )
    assert cancel_res.status_code == 409
    assert cancel_res.json()["error"]["code"] == "TRANSFER_ALREADY_SENT"

    with session_local() as session:
        row = session.get(TransferModel, tr)
        assert row is not None
        assert row.outcome == "sent"


def test_cancel_race_when_background_settles_mid_request_returns_409(
    env_setup, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, session_local = env_setup
    headers = {"X-Device-Id": "dev-race"}
    tr = _new_pass_transfer(client, headers)
    client.post(f"/api/transfers/{tr}/outcome", headers=headers, json={"outcome": "scheduled"})

    original_get = transfers_router.get_transfer_for_device
    simulated = False

    def _racing_get(db_session, transfer_id: str, device_id: str):
        nonlocal simulated
        row = original_get(db_session, transfer_id, device_id)
        if not simulated and row is not None and transfer_id == tr:
            simulated = True
            with session_local() as bg_session:
                bg_row = bg_session.get(TransferModel, transfer_id)
                assert bg_row is not None
                bg_row.outcome = "sent"
                bg_session.commit()
        return row

    monkeypatch.setattr(transfers_router, "get_transfer_for_device", _racing_get)

    cancel_res = client.post(
        f"/api/transfers/{tr}/outcome",
        headers=headers,
        json={"outcome": "cancelled"},
    )
    assert cancel_res.status_code == 409
    assert cancel_res.json()["error"]["code"] == "TRANSFER_ALREADY_SENT"

    with session_local() as session:
        row = session.get(TransferModel, tr)
        assert row is not None
        assert row.outcome == "sent"


def test_lifespan_periodic_settle_loop_settles_due_transfers(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "test_lifespan_settle.db"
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
            delayed_transfer_settle_interval_seconds=0.05,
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

    now = now_vn()
    past_ts = format_iso_vn(now - timedelta(minutes=2))
    future_ts = format_iso_vn(now + timedelta(minutes=10))
    created_ts = format_iso_vn(now - timedelta(minutes=20))

    try:
        with TestClient(main.app):
            with test_session_local() as session:
                session.add_all(
                    [
                        TransferModel(
                            id="tr-bg-overdue",
                            device_id="dev-bg-loop",
                            amount=100_000,
                            recipient_name="A",
                            recipient_account="0000 0000 0001",
                            note="",
                            status="pass",
                            outcome="scheduled",
                            scheduled_at=past_ts,
                            created_at=created_ts,
                        ),
                        TransferModel(
                            id="tr-bg-future",
                            device_id="dev-bg-loop",
                            amount=200_000,
                            recipient_name="B",
                            recipient_account="0000 0000 0002",
                            note="",
                            status="pass",
                            outcome="scheduled",
                            scheduled_at=future_ts,
                            created_at=created_ts,
                        ),
                    ]
                )
                session.commit()

            deadline = time.monotonic() + 1.5
            overdue_outcome = None
            while time.monotonic() < deadline:
                with test_session_local() as session:
                    overdue_row = session.get(TransferModel, "tr-bg-overdue")
                    if overdue_row is not None:
                        overdue_outcome = overdue_row.outcome
                        if overdue_outcome == "sent":
                            break
                time.sleep(0.02)

            assert overdue_outcome == "sent"
            with test_session_local() as session:
                future_row = session.get(TransferModel, "tr-bg-future")
                assert future_row is not None
                assert future_row.outcome == "scheduled"
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()
