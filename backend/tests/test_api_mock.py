"""Kiểm thử toàn bộ 9 nhóm endpoint ở chế độ USE_MOCK_AI=true."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import jsonschema
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.seed import seed_demo_data

REPO_ROOT = config.REPO_ROOT
ANALYZE_SCHEMA = json.loads(
    (REPO_ROOT / "ai" / "schemas" / "analyze_evidence.schema.json").read_text(encoding="utf-8")
)
TRANSFER_SCHEMA = json.loads(
    (REPO_ROOT / "ai" / "schemas" / "transfer_check.schema.json").read_text(encoding="utf-8")
)

PNG_MAGIC_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPEG_MAGIC_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP_MAGIC_BYTES = b"RIFF\x24\x00\x00\x00WEBP" + b"\x00" * 32


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test.db"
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
        # Kiểm tra seed idempotent khi gọi lần hai
        seed_demo_data(session)

    try:
        with TestClient(main.app) as test_client:
            yield test_client
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def test_demo_cases_seeded_and_device_isolation(client: TestClient) -> None:
    res = client.get("/api/cases", headers={"X-Device-Id": "device-a"})
    assert res.status_code == 200
    items = res.json()["items"]
    ids = {item["id"] for item in items}
    assert {"demo-cong-an", "demo-dau-tu", "demo-an-toan"}.issubset(ids)
    # Sắp xếp mới cập nhật đứng trước
    updated_list = [item["updated_at"] for item in items]
    assert updated_list == sorted(updated_list, reverse=True)

    # Thiết bị A tạo hồ sơ riêng
    created_res = client.post(
        "/api/cases",
        headers={"X-Device-Id": "device-a"},
        json={"title": "Số lạ gọi đòi nợ", "channel": "call"},
    )
    assert created_res.status_code == 201
    case_id = created_res.json()["id"]

    # Thiết bị A đọc được
    assert client.get(f"/api/cases/{case_id}", headers={"X-Device-Id": "device-a"}).status_code == 200
    # Thiết bị B không thấy và nhận 404 CASE_NOT_FOUND
    other_res = client.get(f"/api/cases/{case_id}", headers={"X-Device-Id": "device-b"})
    assert other_res.status_code == 404
    assert other_res.json()["error"]["code"] == "CASE_NOT_FOUND"

    # Cả hai đều xem được hồ sơ demo
    demo_res = client.get("/api/cases/demo-cong-an", headers={"X-Device-Id": "device-b"})
    assert demo_res.status_code == 200
    assert demo_res.json()["is_demo"] is True
    assert len(demo_res.json()["timeline"]) > 0


def test_add_evidence_text_link_qr_and_images_with_validation(client: TestClient) -> None:
    headers = {"X-Device-Id": "device-ev"}
    case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Nghi vấn giả công an", "channel": "zalo"},
    ).json()["id"]

    # 1. Text an toàn
    res_safe = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Chiều nay mẹ nấu cơm sớm nhé."},
    )
    assert res_safe.status_code == 200
    body_safe = res_safe.json()
    jsonschema.validate(body_safe["evidence"]["analysis"], ANALYZE_SCHEMA)
    assert body_safe["evidence"]["analysis"]["risk_level"] == "safe"
    assert body_safe["case"]["risk_level"] == "safe"

    # 2. Text đáng ngờ (có số tiền và từ khóa)
    res_check = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": "Bạn chuyển 2 triệu vào tài khoản 123456789 giúp mình"},
    )
    assert res_check.status_code == 200
    body_check = res_check.json()
    jsonschema.validate(body_check["evidence"]["analysis"], ANALYZE_SCHEMA)
    assert body_check["evidence"]["analysis"]["risk_level"] == "check"
    assert body_check["case"]["risk_level"] == "check"

    # 3. Link và QR
    res_link = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "link", "content": "http://quatang-mienphi.example/nhan"},
    )
    assert res_link.status_code == 200
    jsonschema.validate(res_link.json()["evidence"]["analysis"], ANALYZE_SCHEMA)

    res_qr = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "qr", "content": "http://thanhtoan-nhanh.example/qr/0001"},
    )
    assert res_qr.status_code == 200
    jsonschema.validate(res_qr.json()["evidence"]["analysis"], ANALYZE_SCHEMA)

    # 4. Ảnh giả định dạng (sai magic bytes) -> 415 UNSUPPORTED_FILE
    res_bad_img = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "true"},
        files={"file": ("fake.png", b"anh-gia", "image/png")},
    )
    assert res_bad_img.status_code == 415
    assert res_bad_img.json()["error"]["code"] == "UNSUPPORTED_FILE"

    # 5. Ảnh > 10 MB -> 413 FILE_TOO_LARGE
    res_big = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "false"},
        files={"file": ("big.png", PNG_MAGIC_BYTES + b"\x00" * (10 * 1024 * 1024), "image/png")},
    )
    assert res_big.status_code == 413
    assert res_big.json()["error"]["code"] == "FILE_TOO_LARGE"

    # 6. Ảnh hợp lệ không lưu (store_image=false)
    res_no_store = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "false"},
        files={"file": ("chat.jpg", JPEG_MAGIC_BYTES, "image/jpeg")},
    )
    assert res_no_store.status_code == 200
    ev_no_store = res_no_store.json()["evidence"]
    assert ev_no_store["image_stored"] is False
    assert ev_no_store["preview"] is None

    # 7. Ảnh WebP hợp lệ có lưu (store_image=true) và đọc lại công khai qua /api/uploads/{filename}
    res_stored = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "image", "store_image": "true"},
        files={"file": ("chat.webp", WEBP_MAGIC_BYTES, "image/webp")},
    )
    assert res_stored.status_code == 200
    stored_body = res_stored.json()
    jsonschema.validate(stored_body["evidence"]["analysis"], ANALYZE_SCHEMA)
    assert stored_body["evidence"]["image_stored"] is True
    preview_url = stored_body["evidence"]["preview"]
    assert preview_url.startswith("/api/uploads/")
    assert stored_body["case"]["risk_level"] == "danger"
    assert len(stored_body["case"]["timeline"]) == len(stored_body["case"]["analysis"]["messages"])

    img_get = client.get(preview_url)
    assert img_get.status_code == 200
    assert img_get.content == WEBP_MAGIC_BYTES


def test_transfer_flows_pass_safe_and_risky(client: TestClient) -> None:
    headers = {"X-Device-Id": "device-tr"}

    # 1. Giao dịch < 5 triệu không kèm case_id -> pass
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
    pass_id = pass_res.json()["transfer_id"]

    # Gửi answer cho giao dịch đã pass -> 409 TRANSFER_FINISHED
    fin_res = client.post(
        f"/api/transfers/{pass_id}/answer",
        headers=headers,
        json={"answer": "Tôi muốn trả lời thêm"},
    )
    assert fin_res.status_code == 409
    assert fin_res.json()["error"]["code"] == "TRANSFER_FINISHED"

    # 2. Giao dịch >= 5 triệu tới tài khoản chưa từng bị báo, chọn câu trả lời an toàn ở lượt 1 -> verdict safe
    safe_start = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 10_000_000,
            "recipient_name": "Nguyen Van Gia",
            "recipient_account": "0000 5555 6666",
            "note": "Gui tien nha",
        },
    )
    assert safe_start.status_code == 200
    q1 = safe_start.json()
    assert q1["status"] == "question"
    assert q1["question_number"] == 1
    assert 2 <= len(q1["suggested_answers"]) <= 4
    jsonschema.validate({k: v for k, v in q1.items() if k != "transfer_id"}, TRANSFER_SCHEMA)

    safe_verdict = client.post(
        f"/api/transfers/{q1['transfer_id']}/answer",
        headers=headers,
        json={"answer": "Người thân, tôi đã gọi điện xác nhận"},
    )
    assert safe_verdict.status_code == 200
    sv = safe_verdict.json()
    assert sv["status"] == "verdict"
    assert sv["verdict"]["risk_level"] == "safe"
    assert sv["verdict"]["request_screenshot"] is False
    assert sv["verdict"]["case_id"] is None
    assert sv["verdict"]["seen_in_cases"] == 0

    # 3. Giao dịch rủi ro, trả lời 2 câu -> verdict danger + tự mở hồ sơ
    risk_start = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 1111 2222",
            "note": "chuyen tien xac minh ho so",
        },
    ).json()
    tr_id = risk_start["transfer_id"]

    ans1 = client.post(
        f"/api/transfers/{tr_id}/answer",
        headers=headers,
        json={"answer": "Chỉ quen qua mạng"},
    )
    assert ans1.status_code == 200
    assert ans1.json()["status"] == "question"
    assert ans1.json()["question_number"] == 2

    ans2 = client.post(
        f"/api/transfers/{tr_id}/answer",
        headers=headers,
        json={"answer": "Có, họ bảo phải chuyển ngay"},
    )
    assert ans2.status_code == 200
    verdict_body = ans2.json()
    assert verdict_body["status"] == "verdict"
    v = verdict_body["verdict"]
    assert v["risk_level"] == "danger"
    assert v["request_screenshot"] is True
    assert v["case_id"] is not None
    assert v["seen_in_cases"] >= 1
    # Hồ sơ vừa tự mở có thể xem được ngay từ thiết bị này
    opened_case = client.get(f"/api/cases/{v['case_id']}", headers=headers)
    assert opened_case.status_code == 200
    assert opened_case.json()["risk_level"] == "danger"


def test_report_share_and_ops_endpoints(client: TestClient) -> None:
    headers = {"X-Device-Id": "device-c3"}

    # Tạo hồ sơ mới chưa có bằng chứng -> report trả 422 CASE_EMPTY
    empty_case_id = client.post(
        "/api/cases",
        headers=headers,
        json={"title": "Hồ sơ trống", "channel": "sms"},
    ).json()["id"]
    empty_rep = client.post(f"/api/cases/{empty_case_id}/report", headers=headers, json={})
    assert empty_rep.status_code == 422
    assert empty_rep.json()["error"]["code"] == "CASE_EMPTY"

    # Thêm bằng chứng giả công an để test report + share + ops
    ev_res = client.post(
        f"/api/cases/{empty_case_id}/evidence",
        headers=headers,
        data={
            "kind": "text",
            "content": (
                "Công an yêu cầu chuyển 15.000.000đ vào 1234 5678 9999 "
                "qua http://xacminh-hoso.example/khai-bao, gọi 0900 000 009"
            ),
        },
    )
    assert ev_res.status_code == 200

    # Report
    rep_res = client.post(
        f"/api/cases/{empty_case_id}/report",
        headers=headers,
        json={"lost_amount": 15_000_000, "transferred_at": "2026-11-25T20:00:00+07:00"},
    )
    assert rep_res.status_code == 200
    rep_body = rep_res.json()
    assert len(rep_body["golden_hour_steps"]) >= 4
    assert "ĐƠN TỐ GIÁC TỘI PHẠM" in rep_body["complaint_text"]
    assert rep_body["ops_summary"]

    # Share tạo mới -> 201 và token >= 16 ký tự
    share_res = client.post(f"/api/cases/{empty_case_id}/share", headers=headers)
    assert share_res.status_code == 201
    share_data = share_res.json()
    assert len(share_data["token"]) >= 16
    assert share_data["url"].endswith(f"/share/{share_data['token']}")
    assert share_data["expires_at"].endswith("+07:00")

    # Đọc share công khai không cần X-Device-Id
    get_share = client.get(f"/api/share/{share_data['token']}")
    assert get_share.status_code == 200
    share_summary = get_share.json()
    assert set(share_summary.keys()) == {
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
    assert share_summary["is_demo"] is False

    # Share demo còn hạn và hết hạn
    assert client.get("/api/share/demo-share-cong-an").status_code == 200
    expired = client.get("/api/share/demo-share-het-han")
    assert expired.status_code == 410
    assert expired.json()["error"]["code"] == "SHARE_EXPIRED"

    not_found = client.get("/api/share/khong-ton-tai")
    assert not_found.status_code == 404
    assert not_found.json()["error"]["code"] == "SHARE_NOT_FOUND"

    # Ops cases công khai, chỉ trả check/danger, dữ liệu đã che
    ops_res = client.get("/api/ops/cases")
    assert ops_res.status_code == 200
    ops_items = ops_res.json()["items"]
    assert all(item["risk_level"] in {"check", "danger"} for item in ops_items)
    target_ops = next(item for item in ops_items if item["id"] == empty_case_id)
    assert target_ops["reported"] is True
    assert target_ops["max_amount"] == 15_000_000
    assert target_ops["masked_accounts"] == ["******9999"]
    assert target_ops["masked_phones"] == ["0900 *** 009"]
    assert target_ops["link_domains"] == ["xacminh-hoso.example"]
    assert "title" not in target_ops



def _demo_transfer_to_verdict(client: TestClient, device: str, account: str) -> dict:
    headers = {"X-Device-Id": device}
    start = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": account,
            "note": "chuyen tien xac minh ho so",
        },
    ).json()
    body = start
    for answer in ("Chỉ quen qua mạng", "Có, họ bảo phải chuyển ngay", "Có"):
        if body["status"] != "question":
            break
        body = client.post(
            f"/api/transfers/{start['transfer_id']}/answer", headers=headers, json={"answer": answer}
        ).json()
    assert body["status"] == "verdict"
    return body["verdict"]


def test_demo_recipient_transfers_do_not_pollute_public_ops(client: TestClient) -> None:
    """Lượt thử chuyển tiền cho người nhận mẫu vẫn tự mở hồ sơ cho người thử,
    nhưng không hiện ở trang vận hành, cụm đường dây hay số "Có trong N hồ sơ"."""
    first = _demo_transfer_to_verdict(client, "dev-thu-1", "0000 1111 2222")
    assert first["case_id"] is not None
    own = client.get("/api/cases", headers={"X-Device-Id": "dev-thu-1"}).json()["items"]
    assert first["case_id"] in [c["id"] for c in own]

    second = _demo_transfer_to_verdict(client, "dev-thu-2", "0000 1111 2222")
    assert second["seen_in_cases"] == first["seen_in_cases"]

    ops = client.get("/api/ops/cases").json()
    ops_ids = [c["id"] for c in ops["items"]]
    assert first["case_id"] not in ops_ids and second["case_id"] not in ops_ids
    clusters = client.get("/api/ops/clusters").json()["items"]
    assert clusters, "cụm mẫu vẫn phải còn"
    for cluster in clusters:
        assert first["case_id"] not in cluster["case_ids"]
        assert second["case_id"] not in cluster["case_ids"]

    # Tài khoản không thuộc dữ liệu mẫu thì vẫn lên trang vận hành như cũ
    real = _demo_transfer_to_verdict(client, "dev-that", "1234 5678 9999")
    assert real["case_id"] in [c["id"] for c in client.get("/api/ops/cases").json()["items"]]
