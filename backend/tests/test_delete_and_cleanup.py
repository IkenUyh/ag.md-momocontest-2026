"""Kiểm thử xóa hồ sơ (DELETE /api/cases/{id}) và tác vụ dọn ảnh sau 30 ngày."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.models import (
    CaseModel,
    EvidenceModel,
    ReportModel,
    ShareModel,
    TransferModel,
)
from app.seed import seed_demo_data
from app.services.cleanup import cleanup_expired_images
from app.time_utils import format_iso_vn, now_vn

PNG_MAGIC_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def _setup_isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_delete.db"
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
            rate_limit_ai_per_minute=0,
            image_retention_days=30,
            image_cleanup_interval_seconds=86400,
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

    return test_engine, test_session_local, upload_dir


@pytest.fixture()
def env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    test_engine, test_session_local, upload_dir = _setup_isolated_env(tmp_path, monkeypatch)
    try:
        with TestClient(main.app) as client:
            yield client, test_session_local, upload_dir
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def test_delete_case_removes_files_and_related_records_and_unlinks_transfer(env) -> None:
    client, session_local, upload_dir = env
    headers = {"X-Device-Id": "device-owner-1"}

    # 1. Tạo hồ sơ và thêm ảnh có lưu trên đĩa
    case_res = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Kẻ lạ giả công an", "channel": "zalo"},
    )
    assert case_res.status_code == 201
    case_id = case_res.json()["id"]

    ev_res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "true"},
        files={"file": ("chat.png", PNG_MAGIC_BYTES, "image/png")},
    )
    assert ev_res.status_code == 200
    ev_body = ev_res.json()["evidence"]
    ev_id = ev_body["id"]
    preview_url = ev_body["preview"]
    assert preview_url and preview_url.startswith("/api/uploads/")

    filename = preview_url.removeprefix("/api/uploads/")
    stored_file = upload_dir / filename
    assert stored_file.is_file()
    assert client.get(preview_url).status_code == 200

    # 2. Tạo link chia sẻ, báo cáo giờ vàng và giao dịch gắn với hồ sơ
    share_res = client.post(f"/api/cases/{case_id}/share", headers=headers)
    assert share_res.status_code == 201
    share_token = share_res.json()["token"]

    report_res = client.post(
        f"/api/cases/{case_id}/report",
        headers=headers,
        json={"lost_amount": 15_000_000},
    )
    assert report_res.status_code == 200

    transfer_res = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 15_000_000,
            "recipient_name": "Nguyen Van Gia",
            "recipient_account": "0000 1111 2222",
            "note": "xac minh",
            "case_id": case_id,
        },
    )
    assert transfer_res.status_code == 200
    transfer_id = transfer_res.json()["transfer_id"]

    # 3. Giả lập sự có mặt của bảng predictions và case_entities gắn với hồ sơ
    with session_local() as session:
        session.execute(
            text(
                "CREATE TABLE predictions ("
                "id TEXT PRIMARY KEY, "
                "case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, "
                "evidence_id TEXT NOT NULL REFERENCES evidences(id) ON DELETE CASCADE)"
            )
        )
        session.execute(
            text(
                "CREATE TABLE case_entities ("
                "id TEXT PRIMARY KEY, "
                "case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, "
                "evidence_id TEXT REFERENCES evidences(id) ON DELETE CASCADE)"
            )
        )
        session.execute(
            text("INSERT INTO predictions (id, case_id, evidence_id) VALUES (:id, :c, :e)"),
            {"id": "pred-1", "c": case_id, "e": ev_id},
        )
        session.execute(
            text("INSERT INTO case_entities (id, case_id, evidence_id) VALUES (:id, :c, :e)"),
            {"id": "ent-1", "c": case_id, "e": ev_id},
        )
        session.commit()

    # 4. Xóa hồ sơ
    del_res = client.delete(f"/api/cases/{case_id}", headers=headers)
    assert del_res.status_code == 204
    assert del_res.content == b""

    # 5. File ảnh biến mất trên đĩa và /api/uploads trả 404
    assert not stored_file.exists()
    assert client.get(preview_url).status_code == 404

    # 6. Hồ sơ không còn trong danh sách, chi tiết và chia sẻ trả 404
    list_ids = [item["id"] for item in client.get("/api/cases", headers=headers).json()["items"]]
    assert case_id not in list_ids
    assert client.get(f"/api/cases/{case_id}", headers=headers).status_code == 404
    assert client.get(f"/api/share/{share_token}").status_code == 404

    # 7. Bảng liên quan sạch sẽ, nhưng giao dịch giữ lại với case_id = None
    with session_local() as session:
        assert session.get(CaseModel, case_id) is None
        assert list(session.scalars(select(EvidenceModel).where(EvidenceModel.case_id == case_id))) == []
        assert list(session.scalars(select(ShareModel).where(ShareModel.case_id == case_id))) == []
        assert list(session.scalars(select(ReportModel).where(ReportModel.case_id == case_id))) == []
        assert session.execute(
            text("SELECT COUNT(*) FROM predictions WHERE case_id = :c"), {"c": case_id}
        ).scalar_one() == 0
        assert session.execute(
            text("SELECT COUNT(*) FROM case_entities WHERE case_id = :c"), {"c": case_id}
        ).scalar_one() == 0

        tr_row = session.get(TransferModel, transfer_id)
        assert tr_row is not None
        assert tr_row.case_id is None


def test_delete_case_rejects_other_device_demo_missing_and_no_header(env) -> None:
    client, _session_local, upload_dir = env
    owner_headers = {"X-Device-Id": "device-owner"}
    other_headers = {"X-Device-Id": "device-other"}

    case_id = client.post(
        "/api/cases",
        headers=owner_headers,
        json={"title": "Hồ sơ riêng", "channel": "sms"},
    ).json()["id"]

    ev_res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=owner_headers,
        data={"kind": "image", "store_image": "true"},
        files={"file": ("chat.png", PNG_MAGIC_BYTES, "image/png")},
    )
    filename = ev_res.json()["evidence"]["preview"].removeprefix("/api/uploads/")
    stored_file = upload_dir / filename
    assert stored_file.is_file()

    # Thiếu header X-Device-Id -> 400 MISSING_DEVICE_ID
    no_header = client.delete(f"/api/cases/{case_id}")
    assert no_header.status_code == 400
    assert no_header.json()["error"]["code"] == "MISSING_DEVICE_ID"

    # Thiết bị khác không xóa được -> 404 CASE_NOT_FOUND, ảnh và hồ sơ còn nguyên
    other_del = client.delete(f"/api/cases/{case_id}", headers=other_headers)
    assert other_del.status_code == 404
    assert other_del.json()["error"]["code"] == "CASE_NOT_FOUND"
    assert stored_file.is_file()
    assert client.get(f"/api/cases/{case_id}", headers=owner_headers).status_code == 200

    # Hồ sơ không tồn tại -> 404 CASE_NOT_FOUND
    missing_del = client.delete("/api/cases/case-khong-ton-tai", headers=owner_headers)
    assert missing_del.status_code == 404
    assert missing_del.json()["error"]["code"] == "CASE_NOT_FOUND"

    # Hồ sơ demo không xóa được -> 422 VALIDATION_ERROR
    demo_del = client.delete("/api/cases/demo-cong-an", headers=owner_headers)
    assert demo_del.status_code == 422
    assert demo_del.json()["error"]["code"] == "VALIDATION_ERROR"
    assert client.get("/api/cases/demo-cong-an", headers=owner_headers).status_code == 200


def test_cleanup_expired_images_removes_old_files_keeps_recent_and_demo(env) -> None:
    client, session_local, upload_dir = env
    headers = {"X-Device-Id": "device-cleanup"}
    case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Hồ sơ test dọn ảnh", "channel": "zalo"},
    ).json()["id"]

    old_res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "true"},
        files={"file": ("old.png", PNG_MAGIC_BYTES, "image/png")},
    ).json()["evidence"]
    fresh_res = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "true"},
        files={"file": ("fresh.png", PNG_MAGIC_BYTES, "image/png")},
    ).json()["evidence"]

    old_file = upload_dir / old_res["preview"].removeprefix("/api/uploads/")
    fresh_file = upload_dir / fresh_res["preview"].removeprefix("/api/uploads/")
    assert old_file.is_file()
    assert fresh_file.is_file()

    now = now_vn()
    with session_local() as session:
        old_ev = session.get(EvidenceModel, old_res["id"])
        fresh_ev = session.get(EvidenceModel, fresh_res["id"])
        assert old_ev is not None and fresh_ev is not None
        old_ev.created_at = format_iso_vn(now - timedelta(days=31))
        fresh_ev.created_at = format_iso_vn(now - timedelta(days=5))
        session.commit()

    with session_local() as session:
        removed_count = cleanup_expired_images(session, retention_days=30, now=now)
        assert removed_count == 1

    assert not old_file.exists()
    assert fresh_file.is_file()

    with session_local() as session:
        old_after = session.get(EvidenceModel, old_res["id"])
        fresh_after = session.get(EvidenceModel, fresh_res["id"])
        demo_after = session.get(EvidenceModel, "ev-cong-an-2")
        assert old_after is not None
        assert old_after.image_stored is False
        assert old_after.preview is None
        assert old_after.file_path is None
        assert fresh_after is not None
        assert fresh_after.image_stored is True
        assert fresh_after.preview == fresh_res["preview"]
        assert demo_after is not None
        assert demo_after.image_stored is True

    # Chạy dọn với mốc thời gian xa vẫn không chạm vào ảnh hồ sơ demo
    with session_local() as session:
        cleanup_expired_images(session, retention_days=30, now=now + timedelta(days=3650))
        demo_still = session.get(EvidenceModel, "ev-cong-an-2")
        assert demo_still is not None
        assert demo_still.image_stored is True
        assert demo_still.preview == "/mock/chat-cong-an.svg"


def test_lifespan_runs_image_cleanup_on_startup_and_cors_allows_delete(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    test_engine, test_session_local, upload_dir = _setup_isolated_env(tmp_path, monkeypatch)
    try:
        upload_dir.mkdir(parents=True, exist_ok=True)
        expired_file = upload_dir / "expired-startup.png"
        expired_file.write_bytes(PNG_MAGIC_BYTES)
        expired_ts = format_iso_vn(now_vn() - timedelta(days=35))

        with test_session_local() as session:
            session.add(
                CaseModel(
                    id="case-startup-cleanup",
                    device_id="device-startup",
                    title="Hồ sơ quá 30 ngày",
                    channel="zalo",
                    created_at=expired_ts,
                    updated_at=expired_ts,
                    risk_level="safe",
                    reported=False,
                    is_demo=False,
                )
            )
            session.add(
                EvidenceModel(
                    id="ev-startup-expired",
                    case_id="case-startup-cleanup",
                    kind="image",
                    created_at=expired_ts,
                    preview="/api/uploads/expired-startup.png",
                    image_stored=True,
                    file_path="expired-startup.png",
                    analysis_json="{}",
                )
            )
            session.commit()

        # Mở app lần đầu -> lifespan phải tự chạy dọn ảnh hết hạn
        with TestClient(main.app) as client:
            assert not expired_file.exists()
            with test_session_local() as session:
                ev = session.get(EvidenceModel, "ev-startup-expired")
                assert ev is not None
                assert ev.image_stored is False
                assert ev.preview is None
                assert ev.file_path is None

            preflight = client.options(
                "/api/cases/case-startup-cleanup",
                headers={
                    "Origin": "http://localhost:5173",
                    "Access-Control-Request-Method": "DELETE",
                    "Access-Control-Request-Headers": "X-Device-Id",
                },
            )
            assert preflight.status_code == 200
            assert "DELETE" in preflight.headers.get("access-control-allow-methods", "")
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()
