"""Kiểm thử gom cụm đường dây ở /api/ops/clusters và phần kịch bản của seen_in_cases ở CP2."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.seed import seed_demo_data
from app.services import clusters as clusters_service
from app.services.clusters import group_cases, invalidate_ops_clusters_cache


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    test_engine = db.build_engine(f"sqlite:///{tmp_path / 'test_clusters.db'}")
    test_session_local = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    monkeypatch.setattr(db, "engine", test_engine)
    monkeypatch.setattr(db, "SessionLocal", test_session_local)
    monkeypatch.setattr(main, "SessionLocal", test_session_local)
    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, use_mock_ai=True, upload_dir=str(tmp_path / "uploads")),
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
        session.commit()
    try:
        with TestClient(main.app) as test_client:
            yield test_client
    finally:
        main.app.dependency_overrides.clear()


def test_group_cases_links_transitively_and_drops_singletons() -> None:
    entities = [
        ("a", "phone", "0900000001"),
        ("b", "phone", "0900000001"),
        ("b", "account", "000011112222"),
        ("c", "account", "000011112222"),
        ("d", "domain", "chi-rieng.example"),
    ]
    groups = group_cases(["a", "b", "c", "d"], entities)
    assert [sorted(g) for g in groups] == [["a", "b", "c"]]


def test_ops_clusters_groups_demo_cases_by_shared_entities(client: TestClient) -> None:
    res = client.get("/api/ops/clusters")
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 1
    cluster = items[0]

    assert set(cluster["case_ids"]) == {
        "demo-cong-an",
        "demo-dau-tu",
        "ops-mau-vneid",
        "ops-mau-tam-giu",
    }
    assert cluster["case_count"] == 4
    assert cluster["risk_level"] == "danger"
    assert cluster["is_demo"] is True
    # Thực thể chung đã che, không lộ số đầy đủ
    assert cluster["shared_accounts"] == ["******2222"]
    assert cluster["shared_phones"] == ["0900 *** 001"]
    assert cluster["shared_domains"] == []

    police, invest = cluster["scenarios"]
    assert (police["id"], police["count"]) == ("gia-danh-cong-an", 3)
    assert police["furthest_step"]["index"] == 5
    assert (invest["id"], invest["count"]) == ("dau-tu-sinh-loi", 1)

    ops_items = {c["id"]: c for c in client.get("/api/ops/cases").json()["items"]}
    assert ops_items["ops-mau-vneid"]["cluster_id"] == cluster["id"]
    assert ops_items["demo-dau-tu"]["cluster_id"] == cluster["id"]


def test_ops_sample_cases_are_hidden_from_user_case_list(client: TestClient) -> None:
    res = client.get("/api/cases", headers={"X-Device-Id": "thiet-bi-cum"})
    ids = {c["id"] for c in res.json()["items"]}
    assert "demo-cong-an" in ids
    assert "ops-mau-vneid" not in ids
    assert "ops-mau-tam-giu" not in ids


def test_cp2_verdict_lists_scenarios_of_other_cases(client: TestClient) -> None:
    headers = {"X-Device-Id": "thiet-bi-cum"}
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
    body = start.json()
    answers = iter(["Chỉ quen qua mạng", "Có, họ bảo phải chuyển ngay", "Không gọi lại được"])
    while body["status"] == "question":
        body = client.post(
            f"/api/transfers/{body['transfer_id']}/answer",
            headers=headers,
            json={"answer": next(answers)},
        ).json()
    assert body["status"] == "verdict"
    verdict = body["verdict"]
    assert verdict["seen_in_cases"] == 2
    by_id = {s["id"]: s for s in verdict["seen_scenarios"]}
    assert by_id["gia-danh-cong-an"]["count"] == 1
    assert by_id["gia-danh-cong-an"]["furthest_step"]["index"] == 5
    assert by_id["dau-tu-sinh-loi"]["count"] == 1
    assert sum(s["count"] for s in verdict["seen_scenarios"]) == verdict["seen_in_cases"]


def _create_risky_case(client: TestClient, device_id: str, title: str, content: str) -> str:
    headers = {"X-Device-Id": device_id}
    created = client.post("/api/cases", headers=headers, json={"title": title, "channel": "zalo"})
    assert created.status_code == 201
    case_id = created.json()["id"]
    ev = client.post(
        f"/api/cases/{case_id}/evidence",
        headers=headers,
        data={"kind": "text", "content": content},
    )
    assert ev.status_code == 200
    assert ev.json()["case"]["risk_level"] in {"check", "danger"}
    return case_id


def test_ops_clusters_uses_ttl_cache_and_recomputes_after_ttl(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls = 0
    original = clusters_service._compute_ops_clusters

    def counting_compute(session):
        nonlocal calls
        calls += 1
        return original(session)

    now = [1000.0]
    monkeypatch.setattr(clusters_service, "_compute_ops_clusters", counting_compute)
    monkeypatch.setattr(clusters_service.time, "monotonic", lambda: now[0])

    first = client.get("/api/ops/clusters")
    second = client.get("/api/ops/clusters")
    cases_res = client.get("/api/ops/cases")
    assert first.status_code == 200
    assert second.status_code == 200
    assert cases_res.status_code == 200
    assert first.json() == second.json()
    assert calls == 1

    # Quá thời hạn TTL thì tính lại một lần
    now[0] += clusters_service.OPS_CLUSTERS_CACHE_TTL_SECONDS + 1.0
    third = client.get("/api/ops/clusters")
    assert third.status_code == 200
    assert calls == 2


def test_ops_clusters_cache_invalidates_on_case_mutations(client: TestClient) -> None:
    # Làm ấm cache trước khi thêm/xóa hồ sơ thật
    initial_clusters = client.get("/api/ops/clusters").json()["items"]
    assert len(initial_clusters) == 1

    c1 = _create_risky_case(
        client,
        "dev-cache-1",
        "Hồ sơ thật 1",
        "Công an yêu cầu chuyển 15 triệu vào tài khoản 8888 7777 6666 ngay.",
    )
    c2 = _create_risky_case(
        client,
        "dev-cache-2",
        "Hồ sơ thật 2",
        "Họ tiếp tục giục chuyển vào tài khoản 8888 7777 6666 để xác minh.",
    )

    after_add = client.get("/api/ops/clusters").json()["items"]
    real_cluster = next((c for c in after_add if not c["is_demo"]), None)
    assert real_cluster is not None
    assert set(real_cluster["case_ids"]) == {c1, c2}
    assert real_cluster["shared_accounts"] == ["******6666"]

    # Xóa một hồ sơ thì cache phải bị xóa ngay và cụm 2 hồ sơ biến mất
    del_res = client.delete(f"/api/cases/{c2}", headers={"X-Device-Id": "dev-cache-2"})
    assert del_res.status_code == 204
    after_delete = client.get("/api/ops/clusters").json()["items"]
    assert all(c["id"] != real_cluster["id"] for c in after_delete)

    # Giao dịch CP2 tự mở hồ sơ rủi ro dùng chung số tài khoản với c1 cũng phải làm mới cache
    tr_headers = {"X-Device-Id": "dev-cache-3"}
    start = client.post(
        "/api/transfers/check",
        headers=tr_headers,
        json={
            "amount": 25_000_000,
            "recipient_name": "NGUYEN VAN TEST",
            "recipient_account": "8888 7777 6666",
            "note": "chuyen tien tam giu",
        },
    ).json()
    body = start
    for ans in ("Chỉ quen qua mạng", "Có, họ bảo phải chuyển ngay"):
        if body["status"] != "question":
            break
        body = client.post(
            f"/api/transfers/{start['transfer_id']}/answer",
            headers=tr_headers,
            json={"answer": ans},
        ).json()
    assert body["status"] == "verdict"
    tr_case_id = body["verdict"]["case_id"]
    assert tr_case_id is not None

    after_transfer = client.get("/api/ops/clusters").json()["items"]
    rebuilt = next((c for c in after_transfer if not c["is_demo"]), None)
    assert rebuilt is not None
    assert set(rebuilt["case_ids"]) == {c1, tr_case_id}


def test_ops_cases_pagination_with_limit_and_cursor(client: TestClient) -> None:
    # Tạo thêm 2 hồ sơ thật để tổng danh sách vượt quá 1 trang nhỏ
    _create_risky_case(
        client,
        "dev-page-1",
        "Hồ sơ phân trang 1",
        "Công an gọi bảo chuyển tiền vào tài khoản 7777 6666 5555.",
    )
    _create_risky_case(
        client,
        "dev-page-2",
        "Hồ sơ phân trang 2",
        "Công an gọi bảo chuyển tiền vào tài khoản 7777 6666 4444.",
    )

    all_res = client.get("/api/ops/cases?limit=100")
    assert all_res.status_code == 200
    all_body = all_res.json()
    assert all_body["next_cursor"] is None
    expected_ids = [item["id"] for item in all_body["items"]]
    assert len(expected_ids) >= 5

    collected_ids: list[str] = []
    cursor: str | None = None
    pages = 0
    while True:
        url = "/api/ops/cases?limit=2" + (f"&cursor={cursor}" if cursor else "")
        page_res = client.get(url)
        assert page_res.status_code == 200
        page = page_res.json()
        assert len(page["items"]) <= 2
        collected_ids.extend(item["id"] for item in page["items"])
        pages += 1
        cursor = page["next_cursor"]
        if cursor is None:
            break

    assert pages >= 3
    assert collected_ids == expected_ids

    for bad_url in (
        "/api/ops/cases?limit=0",
        "/api/ops/cases?limit=101",
        "/api/ops/cases?cursor=con-tro-sai",
    ):
        bad_res = client.get(bad_url)
        assert bad_res.status_code == 422
        assert bad_res.json()["error"]["code"] == "VALIDATION_ERROR"


def test_ops_cluster_review_persists_protects_demo_and_rate_limits(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _create_risky_case(
        client,
        "dev-rev-1",
        "Hồ sơ xác minh 1",
        "Công an yêu cầu chuyển vào tài khoản 9999 8888 7777.",
    )
    _create_risky_case(
        client,
        "dev-rev-2",
        "Hồ sơ xác minh 2",
        "Nhắn tiếp giục chuyển vào tài khoản 9999 8888 7777.",
    )

    clusters = client.get("/api/ops/clusters").json()["items"]
    demo_cluster = next(c for c in clusters if c["is_demo"])
    real_cluster = next(c for c in clusters if not c["is_demo"])
    assert demo_cluster["review_status"] == "unreviewed"
    assert real_cluster["review_status"] == "unreviewed"

    # Cụm mẫu bị từ chối sửa đổi
    demo_res = client.post(
        f"/api/ops/clusters/{demo_cluster['id']}/review",
        json={"status": "false_positive"},
    )
    assert demo_res.status_code == 422
    assert demo_res.json()["error"]["code"] == "VALIDATION_ERROR"

    # Cụm không tồn tại trả 404 CLUSTER_NOT_FOUND
    missing_res = client.post(
        "/api/ops/clusters/cum-khong-co/review",
        json={"status": "confirmed_scam"},
    )
    assert missing_res.status_code == 404
    assert missing_res.json()["error"]["code"] == "CLUSTER_NOT_FOUND"

    # Trạng thái sai trả 422 VALIDATION_ERROR
    bad_status = client.post(
        f"/api/ops/clusters/{real_cluster['id']}/review",
        json={"status": "invalid_status"},
    )
    assert bad_status.status_code == 422
    assert bad_status.json()["error"]["code"] == "VALIDATION_ERROR"

    # Lưu và đọc lại trạng thái kể cả khi xóa cache (giả lập tải lại / hết TTL)
    monkeypatch.setattr(
        config,
        "settings",
        replace(config.settings, rate_limit_write_per_minute=2, rate_limit_window_seconds=60),
    )
    ip_headers = {"X-Forwarded-For": "203.0.113.55"}

    ok_scam = client.post(
        f"/api/ops/clusters/{real_cluster['id']}/review",
        headers=ip_headers,
        json={"status": "confirmed_scam"},
    )
    assert ok_scam.status_code == 200
    assert ok_scam.json()["review_status"] == "confirmed_scam"

    invalidate_ops_clusters_cache()
    fetched = client.get("/api/ops/clusters").json()["items"]
    fetched_real = next(c for c in fetched if c["id"] == real_cluster["id"])
    assert fetched_real["review_status"] == "confirmed_scam"

    ok_fp = client.post(
        f"/api/ops/clusters/{real_cluster['id']}/review",
        headers=ip_headers,
        json={"status": "false_positive"},
    )
    assert ok_fp.status_code == 200
    assert ok_fp.json()["review_status"] == "false_positive"

    # Lượt ghi thứ 3 trong 1 phút từ cùng IP bị rate limit
    blocked = client.post(
        f"/api/ops/clusters/{real_cluster['id']}/review",
        headers=ip_headers,
        json={"status": "unreviewed"},
    )
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMITED"
