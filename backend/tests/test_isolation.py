"""Kiểm thử nhận ra chiêu cô lập (dặn giữ bí mật) ở hồ sơ CP1 và kết luận CP2."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import config, db, main
from app.seed import seed_demo_data
from app.services.isolation import detect_isolation


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    test_engine = db.build_engine(f"sqlite:///{tmp_path / 'test_isolation.db'}")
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


def _other(*texts: str) -> dict:
    return {"messages": [{"sender": "other", "text": t} for t in texts]}


@pytest.mark.parametrize(
    "text",
    [
        "Chuyện này đang điều tra mật, chị không được nói với chồng con",
        "Tuyệt đối không kể với người nhà",
        "Anh giữ bí mật giúp em nhé",
        "Báo công an là không bao giờ gặp lại nó nữa",
        "Không được tắt máy trong lúc làm việc",
    ],
)
def test_detects_secrecy_in_scammer_messages(text: str) -> None:
    found = detect_isolation(scenario_id=None, step_index=None, analysis=_other(text))
    assert found is not None
    assert found["reason"] == "message"
    assert found["quote"] == text


@pytest.mark.parametrize(
    "text",
    [
        "Mẹ chuyển giúp con 3 triệu đóng tiền nhà trọ",
        "Em không biết nói sao với mẹ",
        "Muốn viện dừng giải quyết đơn thì anh phải lo một khoản",
    ],
)
def test_ignores_ordinary_messages(text: str) -> None:
    assert detect_isolation(scenario_id=None, step_index=None, analysis=_other(text)) is None


def test_user_messages_are_not_counted_as_scammer_secrecy() -> None:
    analysis = {"messages": [{"sender": "me", "text": "Tôi sẽ giữ bí mật chuyện này"}]}
    assert detect_isolation(scenario_id=None, step_index=None, analysis=analysis) is None


def test_answers_and_steps() -> None:
    yes = detect_isolation(scenario_id=None, step_index=None, answers=["Có, họ dặn không được kể với ai"])
    assert yes is not None and yes["reason"] == "answer"
    no = detect_isolation(scenario_id=None, step_index=None, answers=["Không, không ai dặn giữ bí mật"])
    assert no is None

    at_step = detect_isolation(scenario_id="gia-danh-cong-an", step_index=3)
    assert at_step is not None and at_step["reason"] == "step"
    assert detect_isolation(scenario_id="gia-danh-cong-an", step_index=2) is None
    assert detect_isolation(scenario_id="dau-tu-sinh-loi", step_index=5) is None


def test_case_detail_includes_isolation_for_police_demo(client: TestClient) -> None:
    headers = {"X-Device-Id": "thiet-bi-co-lap"}
    police = client.get("/api/cases/demo-cong-an", headers=headers).json()
    assert police["isolation"] is not None
    assert police["isolation"]["step"]["index"] >= 3

    invest = client.get("/api/cases/demo-dau-tu", headers=headers).json()
    assert invest["isolation"] is None


def test_cp2_verdict_flags_isolation_from_answer(client: TestClient) -> None:
    headers = {"X-Device-Id": "thiet-bi-co-lap"}
    body = client.post(
        "/api/transfers/check",
        headers=headers,
        json={
            "amount": 45_000_000,
            "recipient_name": "TRAN VAN GIA",
            "recipient_account": "0000 9999 8888",
            "note": "chuyen tien xac minh",
        },
    ).json()
    answers = iter(["Chỉ quen qua mạng", "Có, họ dặn không được kể với ai", "Không gọi lại được"])
    while body["status"] == "question":
        body = client.post(
            f"/api/transfers/{body['transfer_id']}/answer",
            headers=headers,
            json={"answer": next(answers)},
        ).json()
    assert body["status"] == "verdict"
    alert = body["verdict"]["isolation"]
    assert alert is not None
    assert alert["reason"] == "answer"
    assert "không được kể" in alert["quote"]
