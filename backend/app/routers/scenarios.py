"""Router công khai trả danh sách kịch bản lừa đảo từ ai/scenarios/*.json (miễn X-Device-Id)."""

from __future__ import annotations

import json
from functools import lru_cache

from fastapi import APIRouter

from app import config
from app.schemas import ScenarioInfo, ScenariosResponse, ScenarioStepInfo

router = APIRouter(prefix="/api/scenarios", tags=["scenarios"])


@lru_cache(maxsize=1)
def _load_scenarios() -> tuple[ScenarioInfo, ...]:
    scenarios_dir = config.REPO_ROOT / "ai" / "scenarios"
    items: list[ScenarioInfo] = []
    for path in sorted(scenarios_dir.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        steps = sorted(raw.get("steps", []), key=lambda step: step["index"])
        items.append(
            ScenarioInfo(
                id=raw["id"],
                name=raw["name"],
                summary=raw["summary"],
                steps=[
                    ScenarioStepInfo(
                        index=step["index"],
                        name=step["name"],
                        signs=list(step.get("signs", [])),
                    )
                    for step in steps
                ],
                verification_questions=list(raw.get("verification_questions", [])),
                advice=list(raw.get("advice", [])),
            )
        )
    return tuple(items)


@router.get("", response_model=ScenariosResponse)
def list_scenarios() -> ScenariosResponse:
    """Trả toàn bộ kịch bản lừa đảo từ thư viện ai/scenarios."""
    return ScenariosResponse(items=list(_load_scenarios()))
