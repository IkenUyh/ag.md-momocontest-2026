"""Kiểm thử endpoint công khai GET /api/scenarios."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

EXPECTED_SCENARIO_IDS = {
    "dau-tu-sinh-loi",
    "gia-danh-cong-an",
    "hoan-tien-don-hang-ao",
    "muon-tien-nguoi-quen",
    "tinh-cam-qua-mang",
    "trung-thuong",
    "viec-nhe-luong-cao",
    "tong-tien-hinh-anh-nhay-cam",
    "bat-coc-online",
    "dat-hang-nho-ung-tien",
}


def test_list_scenarios_public_without_device_id() -> None:
    with TestClient(app) as client:
        res = client.get("/api/scenarios")

    assert res.status_code == 200
    body = res.json()
    items = body["items"]
    assert len(items) == len(EXPECTED_SCENARIO_IDS)
    assert {item["id"] for item in items} == EXPECTED_SCENARIO_IDS

    expected_item_keys = {
        "id",
        "name",
        "summary",
        "steps",
        "verification_questions",
        "advice",
    }
    expected_step_keys = {"index", "name", "signs"}

    for item in items:
        assert set(item.keys()) == expected_item_keys
        assert isinstance(item["name"], str) and item["name"].strip()
        assert isinstance(item["summary"], str) and item["summary"].strip()
        assert len(item["verification_questions"]) > 0
        assert len(item["advice"]) > 0

        steps = item["steps"]
        assert len(steps) > 0
        for expected_idx, step in enumerate(steps, start=1):
            assert set(step.keys()) == expected_step_keys
            assert step["index"] == expected_idx
            assert isinstance(step["name"], str) and step["name"].strip()
            assert len(step["signs"]) > 0
