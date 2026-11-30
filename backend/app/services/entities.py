"""Chuẩn hóa, lưu trữ và truy vấn thực thể (số tài khoản, SĐT, tên miền) theo hồ sơ."""

from __future__ import annotations

import re
import uuid
from typing import Any
from urllib.parse import urlparse

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.models import CaseEntityModel, CaseModel, not_test_traffic


def normalize_account_entity(value: str) -> str:
    """Chuẩn hóa số tài khoản: bỏ chú thích trong ngoặc, khoảng trắng và dấu phân tách."""
    if not isinstance(value, str):
        return ""
    cleaned = re.sub(r"\([^)]*\)", "", value)
    norm = re.sub(r"[^0-9a-zA-Z]+", "", cleaned).lower()
    if len(norm) < 4 or not any(ch.isdigit() for ch in norm):
        return ""
    return norm


def normalize_phone_entity(value: str) -> str:
    """Chuẩn hóa số điện thoại Việt Nam về dạng 0xxxxxxxxx."""
    if not isinstance(value, str):
        return ""
    digits = re.sub(r"\D", "", value)
    if digits.startswith("0084") and len(digits) >= 13:
        digits = "0" + digits[4:]
    elif digits.startswith("840") and len(digits) in (12, 13):
        digits = digits[2:]
    elif digits.startswith("84") and len(digits) in (11, 12):
        digits = "0" + digits[2:]
    if not digits.startswith("0") or not (9 <= len(digits) <= 11):
        return ""
    return digits


def normalize_domain_entity(value: str) -> str:
    """Chuẩn hóa tên miền: chữ thường, bỏ tiền tố www. và đường dẫn."""
    if not isinstance(value, str):
        return ""
    raw = value.strip()
    if not raw:
        return ""
    candidate = raw if "://" in raw else f"http://{raw}"
    try:
        host = (urlparse(candidate).hostname or "").strip().lower().rstrip(".")
    except ValueError:
        return ""
    if host.startswith("www.") and "." in host[4:]:
        host = host[4:]
    if not host or "." not in host:
        return ""
    return host


def _insert_entity_if_new(
    db: Session,
    *,
    case_id: str,
    evidence_id: str | None,
    kind: str,
    value_norm: str,
    first_seen_at: str,
) -> bool:
    if not value_norm:
        return False
    exists = db.scalar(
        select(CaseEntityModel.id).where(
            CaseEntityModel.case_id == case_id,
            CaseEntityModel.kind == kind,
            CaseEntityModel.value_norm == value_norm,
        )
    )
    if exists is not None:
        return False
    db.add(
        CaseEntityModel(
            id=f"ent-{uuid.uuid4().hex[:12]}",
            case_id=case_id,
            evidence_id=evidence_id,
            kind=kind,
            value_norm=value_norm,
            first_seen_at=first_seen_at,
        )
    )
    db.flush()
    return True


def record_entities_for_evidence(
    db: Session,
    *,
    case_id: str,
    evidence_id: str | None,
    analysis: dict[str, Any],
    seen_at: str,
) -> int:
    """Trích và lưu thực thể từ analysis.entities vào bảng case_entities (bỏ qua nếu đã có)."""
    entities = analysis.get("entities") or {}
    if not isinstance(entities, dict):
        return 0

    inserted = 0
    specs: list[tuple[str, list[Any], Any]] = [
        ("account", list(entities.get("accounts") or []), normalize_account_entity),
        ("phone", list(entities.get("phones") or []), normalize_phone_entity),
        ("domain", list(entities.get("links") or []), normalize_domain_entity),
    ]
    for kind, raw_items, normalizer in specs:
        seen_in_call: set[str] = set()
        for raw in raw_items:
            norm = normalizer(str(raw))
            if not norm or norm in seen_in_call:
                continue
            seen_in_call.add(norm)
            if _insert_entity_if_new(
                db,
                case_id=case_id,
                evidence_id=evidence_id,
                kind=kind,
                value_norm=norm,
                first_seen_at=seen_at,
            ):
                inserted += 1
    return inserted


def record_account_for_case(
    db: Session,
    *,
    case_id: str,
    recipient_account: str,
    seen_at: str,
    evidence_id: str | None = None,
) -> bool:
    """Lưu số tài khoản người nhận từ giao dịch CP2 vào bảng case_entities cho hồ sơ."""
    norm = normalize_account_entity(recipient_account)
    return _insert_entity_if_new(
        db,
        case_id=case_id,
        evidence_id=evidence_id,
        kind="account",
        value_norm=norm,
        first_seen_at=seen_at,
    )


def count_other_risky_cases_for_account(
    db: Session,
    recipient_account: str,
    *,
    exclude_case_id: str | None = None,
) -> int:
    """Đếm số hồ sơ mức check hoặc danger trên mọi thiết bị chứa cùng số tài khoản nhận."""
    norm = normalize_account_entity(recipient_account)
    if not norm:
        return 0
    stmt = (
        select(func.count(func.distinct(CaseEntityModel.case_id)))
        .join(CaseModel, CaseModel.id == CaseEntityModel.case_id)
        .where(
            CaseEntityModel.kind == "account",
            CaseEntityModel.value_norm == norm,
            CaseModel.risk_level.in_(["check", "danger"]),
            not_test_traffic(),
        )
    )
    if exclude_case_id:
        stmt = stmt.where(CaseEntityModel.case_id != exclude_case_id)
    return int(db.scalar(stmt) or 0)


def load_ops_entities_and_counts(
    db: Session,
    case_ids: list[str],
) -> tuple[dict[str, dict[str, list[str]]], dict[str, int]]:
    """Tải danh sách thực thể theo từng hồ sơ và số hồ sơ rủi ro trùng lặp cao nhất cho /ops."""
    if not case_ids:
        return {}, {}

    rows_stmt = (
        select(CaseEntityModel.case_id, CaseEntityModel.kind, CaseEntityModel.value_norm)
        .where(CaseEntityModel.case_id.in_(case_ids))
        .order_by(CaseEntityModel.first_seen_at.asc(), CaseEntityModel.id.asc())
    )
    grouped: dict[str, dict[str, list[str]]] = {}
    for cid, kind, value_norm in db.execute(rows_stmt).all():
        bucket = grouped.setdefault(cid, {"account": [], "phone": [], "domain": []})
        if kind in bucket and value_norm not in bucket[kind]:
            bucket[kind].append(value_norm)

    values_by_kind: dict[str, set[str]] = {}
    for bucket in grouped.values():
        for kind, values in bucket.items():
            if values:
                values_by_kind.setdefault(kind, set()).update(values)

    entity_counts: dict[tuple[str, str], int] = {}
    if values_by_kind:
        kind_filters = [
            and_(CaseEntityModel.kind == kind, CaseEntityModel.value_norm.in_(sorted(vals)))
            for kind, vals in values_by_kind.items()
        ]
        counts_stmt = (
            select(
                CaseEntityModel.kind,
                CaseEntityModel.value_norm,
                func.count(func.distinct(CaseEntityModel.case_id)),
            )
            .join(CaseModel, CaseModel.id == CaseEntityModel.case_id)
            .where(
                CaseModel.risk_level.in_(["check", "danger"]),
                not_test_traffic(),
                or_(*kind_filters),
            )
            .group_by(CaseEntityModel.kind, CaseEntityModel.value_norm)
        )
        entity_counts = {
            (kind, value_norm): int(cnt) for kind, value_norm, cnt in db.execute(counts_stmt).all()
        }

    seen_by_case: dict[str, int] = {}
    for cid in case_ids:
        bucket = grouped.get(cid)
        if not bucket:
            seen_by_case[cid] = 0
            continue
        max_seen = 0
        for kind, values in bucket.items():
            for val in values:
                max_seen = max(max_seen, entity_counts.get((kind, val), 0))
        seen_by_case[cid] = max_seen

    return grouped, seen_by_case
