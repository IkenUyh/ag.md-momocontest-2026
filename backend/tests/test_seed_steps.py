"""Hồ sơ demo phải khớp bước với thư viện ai/scenarios, và DB cũ được đồng bộ lại khi seed."""

from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy.orm import sessionmaker

from app import config, db
from app.models import CaseModel, EvidenceModel, PredictionModel
from app.seed import _demo_seed_specs, seed_demo_data

SCENARIOS = {
    p.stem: json.loads(p.read_text(encoding="utf-8"))
    for p in (config.REPO_ROOT / "ai" / "scenarios").glob("*.json")
}


def _step_name(scenario_id: str, index: int) -> str:
    return next(s["name"] for s in SCENARIOS[scenario_id]["steps"] if s["index"] == index)


def test_demo_analyses_match_scenario_library() -> None:
    for spec in _demo_seed_specs():
        for ev in spec["evidences"]:
            a = ev["analysis"]
            if not a.get("scenario"):
                continue
            sid = a["scenario"]["id"]
            step = a["current_step"]
            assert step["name"] == _step_name(sid, step["index"]), (spec["id"], ev["id"])
            assert step["total"] == len(SCENARIOS[sid]["steps"])
            # Bước hiện tại là bước xa nhất trong các tin của kẻ gian
            indexes = [m["step_index"] for m in a["messages"] if m.get("step_index")]
            if indexes:
                assert max(indexes) == step["index"], (spec["id"], ev["id"])


def test_police_demo_is_at_install_app_step() -> None:
    spec = next(s for s in _demo_seed_specs() if s["id"] == "demo-cong-an")
    last = spec["evidences"][-1]["analysis"]
    assert last["current_step"]["index"] == 4
    install = next(m for m in last["messages"] if "cài ứng dụng" in m["text"])
    assert install["step_index"] == 4


def test_seed_syncs_old_demo_rows(tmp_path: Path) -> None:
    engine = db.build_engine(f"sqlite:///{tmp_path / 'seed.db'}")
    session_local = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    db.init_db(engine)
    with session_local() as session:
        seed_demo_data(session)
        # Giả lập bản cũ đã deploy: bước 3 và dự đoán gắn bước 4
        row = session.get(CaseModel, "demo-cong-an")
        row.current_step_json = json.dumps({"index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật"})
        ev = session.get(EvidenceModel, "ev-cong-an-2")
        ev.analysis_json = json.dumps({"current_step": {"index": 3}})
        session.get(PredictionModel, "pred-demo-cong-an-2").predicted_step_index = 4
        session.commit()

    with session_local() as session:
        seed_demo_data(session)
    with session_local() as session:
        row = session.get(CaseModel, "demo-cong-an")
        assert json.loads(row.current_step_json)["index"] == 4
        ev_analysis = json.loads(session.get(EvidenceModel, "ev-cong-an-2").analysis_json)
        assert ev_analysis["current_step"]["index"] == 4
        assert session.get(PredictionModel, "pred-demo-cong-an-2").predicted_step_index == 5


def test_demo_predictions_address_user_as_ban(tmp_path: Path) -> None:
    # Dự đoán được ghép nguyên vào kết luận CP2, vốn gọi người dùng là "bạn"
    import re

    persona = re.compile(r"\b(bà|anh|chị|cô|chú)\b", re.IGNORECASE)
    texts = [
        ev["analysis"].get("next_step_prediction") or ""
        for spec in _demo_seed_specs()
        for ev in spec["evidences"]
    ]
    engine = db.build_engine(f"sqlite:///{tmp_path / 'seed.db'}")
    session_local = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    db.init_db(engine)
    with session_local() as session:
        seed_demo_data(session)
        texts += [p.text for p in session.query(PredictionModel).all()]
    for text in texts:
        assert not persona.search(text), text


def test_every_scenario_has_a_demo_case() -> None:
    """Trang Hồ sơ có ít nhất một hồ sơ mẫu cho mỗi kịch bản trong thư viện."""
    covered = {
        ev["analysis"]["scenario"]["id"]
        for spec in _demo_seed_specs()
        for ev in spec["evidences"]
        if ev["analysis"].get("scenario")
    }
    assert covered == set(SCENARIOS), set(SCENARIOS) - covered
