"""Router xem link chia sẻ tóm tắt cho người thân (công khai, miễn X-Device-Id)."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError
from app.models import get_share_by_token
from app.schemas import FlaggedSentence, ScenarioRef, ShareSummaryResponse, StepRef
from app.time_utils import now_vn, parse_iso_vn

router = APIRouter(prefix="/api/share", tags=["share"])


@router.get("/{token}", response_model=ShareSummaryResponse)
def get_share_summary(token: str, db: Session = Depends(get_db)) -> ShareSummaryResponse:
    """Trang tóm tắt cho người thân, không cần X-Device-Id."""
    share = get_share_by_token(db, token)
    if share is None or share.case is None:
        raise AppError(404, "SHARE_NOT_FOUND")

    if parse_iso_vn(share.expires_at) <= now_vn():
        raise AppError(410, "SHARE_EXPIRED")

    case = share.case
    scenario_data = json.loads(case.scenario_json) if case.scenario_json else None
    step_data = json.loads(case.current_step_json) if case.current_step_json else None
    analysis_data = json.loads(case.analysis_json) if case.analysis_json else {}

    flagged = [
        FlaggedSentence.model_validate(item)
        for item in analysis_data.get("flagged_sentences", [])
    ]
    advice = [str(item) for item in analysis_data.get("advice", [])]

    return ShareSummaryResponse(
        title=case.title,
        created_at=case.created_at,
        expires_at=share.expires_at,
        risk_level=case.risk_level,  # type: ignore[arg-type]
        scenario=ScenarioRef.model_validate(scenario_data) if scenario_data else None,
        current_step=StepRef.model_validate(step_data) if step_data else None,
        flagged_sentences=flagged,
        advice=advice,
        is_demo=case.is_demo,
    )

