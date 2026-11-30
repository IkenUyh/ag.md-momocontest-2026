"""Router danh sách hồ sơ đã che bớt cho đội vận hành (công khai, miễn X-Device-Id)."""

from __future__ import annotations

import base64
import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError
from app.models import (
    count_cancelled_delayed_transfers,
    count_evidences_for_cases,
    count_real_cases,
    list_ops_cases,
    upsert_cluster_review,
)
from app.rate_limit import require_write_rate_limit
from app.schemas import (
    ClusterReviewRequest,
    OpsCase,
    OpsCasesResponse,
    OpsCluster,
    OpsClustersResponse,
    OpsMetricsResponse,
    ScenarioRef,
    StepRef,
)
from app.services.cases_service import compute_max_amount
from app.services.clusters import build_ops_clusters, invalidate_ops_clusters_cache
from app.services.entities import load_ops_entities_and_counts
from app.services.masking import (
    dedupe_preserve_order,
    mask_account,
    mask_phone,
)
from app.time_utils import now_iso
from app.services.metrics import ai_metrics

router = APIRouter(prefix="/api/ops", tags=["ops"])


def _encode_cursor(updated_at: str, case_id: str) -> str:
    raw = json.dumps([updated_at, case_id], separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _decode_cursor(raw: str) -> tuple[str, str]:
    try:
        padded = raw + "=" * (-len(raw) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        data = json.loads(decoded)
        if (
            isinstance(data, list)
            and len(data) == 2
            and isinstance(data[0], str)
            and isinstance(data[1], str)
            and data[0]
            and data[1]
        ):
            return data[0], data[1]
    except (ValueError, UnicodeDecodeError):
        pass
    raise AppError(422, "VALIDATION_ERROR", "Con trỏ phân trang không hợp lệ.")


@router.get("/cases", response_model=OpsCasesResponse)
def get_ops_cases(
    limit: int = Query(default=30, ge=1, le=100),
    cursor: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> OpsCasesResponse:
    """Trả danh sách hồ sơ mức check hoặc danger đã che thông tin nhạy cảm."""
    decoded_cursor = _decode_cursor(cursor) if cursor else None
    rows = list_ops_cases(db, limit=limit, cursor=decoded_cursor)
    has_more = len(rows) > limit
    page = rows[:limit]
    case_ids = [row.id for row in page]
    counts = count_evidences_for_cases(db, case_ids)
    entities_by_case, seen_counts = load_ops_entities_and_counts(db, case_ids)
    _, membership = build_ops_clusters(db)
    items: list[OpsCase] = []
    for row in page:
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
    next_cursor = _encode_cursor(page[-1].updated_at, page[-1].id) if has_more else None
    return OpsCasesResponse(items=items, next_cursor=next_cursor)


@router.get("/clusters", response_model=OpsClustersResponse)
def get_ops_clusters(db: Session = Depends(get_db)) -> OpsClustersResponse:
    """Trả các cụm hồ sơ nối với nhau qua tài khoản, số điện thoại hoặc tên miền dùng chung."""
    clusters, _ = build_ops_clusters(db)
    return OpsClustersResponse(items=[OpsCluster.model_validate(c) for c in clusters])


@router.post(
    "/clusters/{cluster_id}/review",
    response_model=OpsCluster,
    dependencies=[Depends(require_write_rate_limit)],
)
def review_ops_cluster(
    cluster_id: str,
    payload: ClusterReviewRequest,
    db: Session = Depends(get_db),
) -> OpsCluster:
    """Lưu trạng thái xác minh của chuyên viên cho một cụm hồ sơ."""
    clusters, _ = build_ops_clusters(db)
    target = next((c for c in clusters if c["id"] == cluster_id), None)
    if target is None:
        raise AppError(404, "CLUSTER_NOT_FOUND")
    if target["is_demo"]:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Đây là cụm mẫu nên không thay đổi trạng thái xác minh được.",
        )

    upsert_cluster_review(
        db,
        cluster_id=cluster_id,
        status=payload.status,
        updated_at=now_iso(),
    )
    db.commit()
    invalidate_ops_clusters_cache()
    return OpsCluster.model_validate({**target, "review_status": payload.status})


@router.get("/metrics", response_model=OpsMetricsResponse)
def get_ops_metrics(db: Session = Depends(get_db)) -> OpsMetricsResponse:
    """Trả số liệu vận hành AI trong bộ nhớ và số liệu tổng hợp từ cơ sở dữ liệu."""
    snap = ai_metrics.snapshot()
    return OpsMetricsResponse(
        **snap,
        real_cases_count=count_real_cases(db),
        delayed_transfers_cancelled_count=count_cancelled_delayed_transfers(db),
    )
