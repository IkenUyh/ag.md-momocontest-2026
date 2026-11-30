"""Router danh sách hồ sơ đã che bớt cho đội vận hành (công khai, miễn X-Device-Id)."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    count_cancelled_delayed_transfers,
    count_evidences_for_cases,
    count_real_cases,
    list_ops_cases,
)
from app.schemas import (
    OpsCase,
    OpsCasesResponse,
    OpsCluster,
    OpsClustersResponse,
    OpsMetricsResponse,
    ScenarioRef,
    StepRef,
)
from app.services.cases_service import compute_max_amount
from app.services.clusters import build_ops_clusters
from app.services.entities import load_ops_entities_and_counts
from app.services.masking import (
    dedupe_preserve_order,
    mask_account,
    mask_phone,
)
from app.services.metrics import ai_metrics

router = APIRouter(prefix="/api/ops", tags=["ops"])


@router.get("/cases", response_model=OpsCasesResponse)
def get_ops_cases(db: Session = Depends(get_db)) -> OpsCasesResponse:
    """Trả danh sách hồ sơ mức check hoặc danger đã che thông tin nhạy cảm."""
    rows = list_ops_cases(db)
    case_ids = [row.id for row in rows]
    counts = count_evidences_for_cases(db, case_ids)
    entities_by_case, seen_counts = load_ops_entities_and_counts(db, case_ids)
    _, membership = build_ops_clusters(db)
    items: list[OpsCase] = []
    for row in rows:
        scenario_data = json.loads(row.scenario_json) if row.scenario_json else None
        step_data = json.loads(row.current_step_json) if row.current_step_json else None
        analysis_data = json.loads(row.analysis_json) if row.analysis_json else {}
        case_ents = entities_by_case.get(row.id, {"account": [], "phone": [], "domain": []})

        masked_accounts = dedupe_preserve_order(
            [mask_account(a) for a in case_ents["account"]]
        )
        masked_phones = dedupe_preserve_order(
            [mask_phone(p) for p in case_ents["phone"]]
        )
        link_domains = dedupe_preserve_order(case_ents["domain"])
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
                seen_in_cases=seen_counts.get(row.id, 0),
                cluster_id=membership.get(row.id),
            )
        )
    return OpsCasesResponse(items=items)


@router.get("/clusters", response_model=OpsClustersResponse)
def get_ops_clusters(db: Session = Depends(get_db)) -> OpsClustersResponse:
    """Trả các cụm hồ sơ nối với nhau qua tài khoản, số điện thoại hoặc tên miền dùng chung."""
    clusters, _ = build_ops_clusters(db)
    return OpsClustersResponse(items=[OpsCluster.model_validate(c) for c in clusters])


@router.get("/metrics", response_model=OpsMetricsResponse)
def get_ops_metrics(db: Session = Depends(get_db)) -> OpsMetricsResponse:
    """Trả số liệu vận hành AI trong bộ nhớ và số liệu tổng hợp từ cơ sở dữ liệu."""
    snap = ai_metrics.snapshot()
    return OpsMetricsResponse(
        **snap,
        real_cases_count=count_real_cases(db),
        delayed_transfers_cancelled_count=count_cancelled_delayed_transfers(db),
    )
