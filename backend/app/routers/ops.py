"""Router danh sách hồ sơ đã che bớt cho đội vận hành (công khai, miễn X-Device-Id)."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import count_evidences_for_cases, list_ops_cases, transfer_accounts_for_cases
from app.schemas import OpsCase, OpsCasesResponse, ScenarioRef, StepRef
from app.services.cases_service import compute_max_amount
from app.services.masking import (
    dedupe_preserve_order,
    extract_domain,
    mask_account,
    mask_phone,
)

router = APIRouter(prefix="/api/ops", tags=["ops"])


@router.get("/cases", response_model=OpsCasesResponse)
def get_ops_cases(db: Session = Depends(get_db)) -> OpsCasesResponse:
    """Trả danh sách hồ sơ mức check hoặc danger đã che thông tin nhạy cảm."""
    rows = list_ops_cases(db)
    counts = count_evidences_for_cases(db, [row.id for row in rows])
    transfer_accounts = transfer_accounts_for_cases(db, [row.id for row in rows])
    items: list[OpsCase] = []
    for row in rows:
        scenario_data = json.loads(row.scenario_json) if row.scenario_json else None
        step_data = json.loads(row.current_step_json) if row.current_step_json else None
        analysis_data = json.loads(row.analysis_json) if row.analysis_json else {}
        entities = analysis_data.get("entities") or {}

        masked_accounts = dedupe_preserve_order(
            [
                mask_account(str(a))
                for a in [*(entities.get("accounts") or []), *transfer_accounts.get(row.id, [])]
            ]
        )
        masked_phones = dedupe_preserve_order(
            [mask_phone(str(p)) for p in (entities.get("phones") or [])]
        )
        link_domains = dedupe_preserve_order(
            [extract_domain(str(u)) for u in (entities.get("links") or [])]
        )
        max_amount = (
            row.max_amount if row.max_amount is not None else compute_max_amount(analysis_data)
        )

        items.append(
            OpsCase(
                id=row.id,
                created_at=row.created_at,
                updated_at=row.updated_at,
                channel=row.channel,  # type: ignore[arg-type]
                risk_level=row.risk_level,  # type: ignore[arg-type]
                scenario=ScenarioRef.model_validate(scenario_data) if scenario_data else None,
                current_step=StepRef.model_validate(step_data) if step_data else None,
                evidence_count=counts.get(row.id, 0),
                masked_accounts=masked_accounts,
                masked_phones=masked_phones,
                link_domains=link_domains,
                max_amount=max_amount,
                reported=row.reported,
                is_demo=row.is_demo,
            )
        )
    return OpsCasesResponse(items=items)
