"""Gom hồ sơ nghi vấn thành cụm đường dây khi dùng chung tài khoản, số điện thoại hoặc tên miền.

Hai hồ sơ cùng cụm nếu có ít nhất một thực thể chung, nối bắc cầu (A chung SĐT với B, B chung
tài khoản với C thì A, B, C cùng cụm). Kịch bản không dùng để nối, chỉ dùng để mô tả cụm, vì
một tài khoản nhận tiền có thể phục vụ nhiều kịch bản của cùng một đường dây.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CaseEntityModel, CaseModel, list_ops_cases, not_test_traffic
from app.services.cases_service import compute_max_amount
from app.services.entities import normalize_account_entity
from app.services.masking import mask_account, mask_phone

RISKY_LEVELS = ("check", "danger")
_RISK_ORDER = {"safe": 0, "check": 1, "danger": 2}
UNKNOWN_SCENARIO = "Chưa nhận ra kịch bản"


def _loads(raw: str | None) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def scenario_counts(rows: Iterable[CaseModel]) -> list[dict[str, Any]]:
    """Đếm hồ sơ theo kịch bản, giữ bước xa nhất của mỗi kịch bản. Nhiều hồ sơ đứng trước."""
    buckets: dict[str | None, dict[str, Any]] = {}
    for row in rows:
        scenario = _loads(row.scenario_json) or {}
        sid = scenario.get("id") or None
        name = scenario.get("name") or UNKNOWN_SCENARIO
        bucket = buckets.setdefault(sid, {"id": sid, "name": name, "count": 0, "furthest_step": None})
        bucket["count"] += 1
        step = _loads(row.current_step_json)
        if step and isinstance(step.get("index"), int):
            best = bucket["furthest_step"]
            if best is None or step["index"] > best["index"]:
                bucket["furthest_step"] = {
                    "index": step["index"],
                    "total": step.get("total") or step["index"],
                    "name": step.get("name") or "",
                }
    # Kịch bản đã nhận ra đứng trước hồ sơ chưa nhận ra khi bằng số lượng
    return sorted(buckets.values(), key=lambda b: (-b["count"], b["id"] is None, b["name"]))


def summarize_other_cases_for_account(
    db: Session,
    recipient_account: str,
    *,
    exclude_case_id: str | None = None,
) -> list[dict[str, Any]]:
    """Kịch bản của các hồ sơ nghi vấn khác có cùng số tài khoản nhận (cùng bộ lọc với seen_in_cases)."""
    norm = normalize_account_entity(recipient_account)
    if not norm:
        return []
    stmt = (
        select(CaseModel)
        .join(CaseEntityModel, CaseEntityModel.case_id == CaseModel.id)
        .where(
            CaseEntityModel.kind == "account",
            CaseEntityModel.value_norm == norm,
            CaseModel.risk_level.in_(RISKY_LEVELS),
            not_test_traffic(),
        )
        .distinct()
    )
    if exclude_case_id:
        stmt = stmt.where(CaseModel.id != exclude_case_id)
    return scenario_counts(db.scalars(stmt).all())


def summarize_risky_cases_for_entity(
    db: Session,
    *,
    kind: str,
    value_norm: str,
    exclude_demo: bool = True,
) -> tuple[int, list[dict[str, Any]], str | None, str]:
    """Tổng hợp số hồ sơ rủi ro, kịch bản, thời điểm gần nhất và mức rủi ro cao nhất cho một thực thể."""
    if not value_norm:
        return 0, [], None, "safe"
    stmt = (
        select(CaseModel)
        .join(CaseEntityModel, CaseEntityModel.case_id == CaseModel.id)
        .where(
            CaseEntityModel.kind == kind,
            CaseEntityModel.value_norm == value_norm,
            CaseModel.risk_level.in_(RISKY_LEVELS),
            not_test_traffic(),
        )
        .distinct()
    )
    if exclude_demo:
        stmt = stmt.where(CaseModel.is_demo.is_(False))
    rows = db.scalars(stmt).all()
    if not rows:
        return 0, [], None, "safe"

    scenarios = scenario_counts(rows)
    last_seen_at = max(row.updated_at for row in rows)
    risk_level = max((row.risk_level for row in rows), key=lambda lv: _RISK_ORDER.get(lv, 0))
    return len(rows), scenarios, last_seen_at, risk_level


def _cluster_id(case_ids: list[str]) -> str:
    digest = hashlib.sha1("|".join(sorted(case_ids)).encode("utf-8")).hexdigest()[:10]
    return f"cum-{digest}"


def group_cases(
    case_ids: list[str],
    entities: Iterable[tuple[str, str, str]],
) -> list[list[str]]:
    """Nối các hồ sơ có chung thực thể. entities là (case_id, kind, value_norm). Chỉ trả nhóm >= 2."""
    parent = {cid: cid for cid in case_ids}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    first_owner: dict[tuple[str, str], str] = {}
    for cid, kind, value in entities:
        if cid not in parent or not value:
            continue
        key = (kind, value)
        owner = first_owner.setdefault(key, cid)
        if owner != cid:
            ra, rb = find(owner), find(cid)
            if ra != rb:
                parent[rb] = ra

    groups: dict[str, list[str]] = {}
    for cid in case_ids:
        groups.setdefault(find(cid), []).append(cid)
    return [members for members in groups.values() if len(members) >= 2]


def build_ops_clusters(db: Session) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Trả danh sách cụm (đã che thực thể) và bảng case_id -> cluster_id cho /ops."""
    rows = list_ops_cases(db)
    if not rows:
        return [], {}
    by_id = {row.id: row for row in rows}
    ids = list(by_id)
    entity_rows = db.execute(
        select(CaseEntityModel.case_id, CaseEntityModel.kind, CaseEntityModel.value_norm)
        .where(CaseEntityModel.case_id.in_(ids))
        .order_by(CaseEntityModel.first_seen_at.asc(), CaseEntityModel.id.asc())
    ).all()
    entities = [(cid, kind, value) for cid, kind, value in entity_rows]

    clusters: list[dict[str, Any]] = []
    membership: dict[str, str] = {}
    for members in group_cases(ids, entities):
        member_set = set(members)
        owners: dict[tuple[str, str], set[str]] = {}
        for cid, kind, value in entities:
            if cid in member_set:
                owners.setdefault((kind, value), set()).add(cid)
        shared = [key for key, cids in owners.items() if len(cids) >= 2]

        member_rows = [by_id[cid] for cid in members]
        amounts = []
        for row in member_rows:
            amount = row.max_amount
            if amount is None:
                amount = compute_max_amount(_loads(row.analysis_json) or {})
            if amount is not None:
                amounts.append(amount)

        ordered = sorted(member_rows, key=lambda r: r.updated_at, reverse=True)
        cluster_id = _cluster_id(members)
        for cid in members:
            membership[cid] = cluster_id
        clusters.append(
            {
                "id": cluster_id,
                "case_ids": [r.id for r in ordered],
                "case_count": len(members),
                "risk_level": max((r.risk_level for r in member_rows), key=lambda lv: _RISK_ORDER.get(lv, 0)),
                "scenarios": scenario_counts(member_rows),
                "shared_accounts": [mask_account(v) for k, v in shared if k == "account"],
                "shared_phones": [mask_phone(v) for k, v in shared if k == "phone"],
                "shared_domains": [v for k, v in shared if k == "domain"],
                "total_amount": sum(amounts) if amounts else None,
                "reported_count": sum(1 for r in member_rows if r.reported),
                "first_seen_at": min(r.created_at for r in member_rows),
                "last_seen_at": max(r.updated_at for r in member_rows),
                "is_demo": all(r.is_demo for r in member_rows),
            }
        )

    # Cụm lớn đứng trước, cùng cỡ thì cụm mới cập nhật đứng trước
    clusters.sort(key=lambda c: c["last_seen_at"], reverse=True)
    clusters.sort(key=lambda c: c["case_count"], reverse=True)
    return clusters, membership
