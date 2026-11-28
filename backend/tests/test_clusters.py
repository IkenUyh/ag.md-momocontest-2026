"""Kiểm thử gom cụm đường dây ở /api/ops/clusters và phần kịch bản của seen_in_cases ở CP2."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.seed import seed_demo_data
from app.services.clusters import group_cases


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
