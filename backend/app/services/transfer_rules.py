"""Tầng luật cứng cho Checkpoint 2 quyết định giao dịch nào cần trợ lý hỏi chuyện."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CaseModel, TransferModel, get_case_for_device
from app.rules_loader import load_rules_config, normalize_account, normalize_vietnamese
from app.services.entities import count_other_risky_cases_for_account
from app.services.link_rules import extract_call_forwarding_codes


def _format_vnd(amount: int) -> str:
    return f"{amount:,}đ".replace(",", ".")


def has_prior_successful_transfer(
    db: Session,
    device_id: str,
    recipient_account: str,
) -> bool:
    """Kiểm tra thiết bị này đã từng chuyển thành công (pass hoặc verdict safe) tới tài khoản nhận chưa."""
    target = normalize_account(recipient_account)
    if not target or not device_id:
        return False

    stmt = select(TransferModel).where(
        TransferModel.device_id == device_id,
        TransferModel.status.in_(["pass", "verdict"]),
    )
    for row in db.scalars(stmt).all():
        if normalize_account(row.recipient_account) != target:
            continue
        if row.status == "pass":
            return True
        if row.verdict_json:
            try:
                verdict = json.loads(row.verdict_json)
            except ValueError:
                continue
            if verdict.get("risk_level") == "safe":
                return True
    return False


def evaluate_transfer_rules(
    *,
    amount: int,
    recipient_account: str,
    note: str = "",
    device_id: str | None = None,
    case_id: str | None = None,
    linked_case: CaseModel | None = None,
    db: Session | None = None,
    rules_cfg: dict[str, Any] | None = None,
) -> tuple[bool, list[str]]:
    """Đánh giá 4 điều kiện luật cứng và trả về (should_ask, reasons)."""
    cfg = rules_cfg if rules_cfg is not None else load_rules_config()
    reasons: list[str] = []

    # 1. Giao dịch giá trị lớn
    threshold = int(cfg.get("large_amount_threshold", 5_000_000))
    if amount >= threshold:
        reasons.append(
            f"Số tiền giao dịch lớn (từ {_format_vnd(threshold)} trở lên)."
        )

    # 2. Tài khoản nhận chưa từng giao dịch thành công trên thiết bị này (và không phải tài khoản mẫu quen)
    trusted_accounts = {
        normalize_account(str(acc))
        for acc in (cfg.get("demo_trusted_accounts") or [])
        if str(acc).strip()
    }
    target_account = normalize_account(recipient_account)
    is_trusted = target_account in trusted_accounts
    if not is_trusted:
        seen_before = (
            db is not None
            and bool(device_id)
            and has_prior_successful_transfer(db, str(device_id), recipient_account)
        )
        if not seen_before:
            reasons.append(
                "Tài khoản nhận chưa từng có giao dịch thành công trước đó trên thiết bị này."
            )

    # 3. Nội dung chuyển khoản chứa từ khóa đáng ngờ hoặc cú pháp chuyển tiếp cuộc gọi
    norm_note = normalize_vietnamese(note or "")
    call_forward_codes = extract_call_forwarding_codes(note)
    if norm_note or call_forward_codes:
        keywords = [
            normalize_vietnamese(str(kw))
            for kw in (cfg.get("suspicious_transfer_keywords") or [])
            if str(kw).strip()
        ]
        matched_keywords = [kw for kw in keywords if kw and kw in norm_note]
        if matched_keywords or call_forward_codes:
            matched_display = [*matched_keywords, *call_forward_codes][:4]
            reasons.append(
                "Nội dung chuyển khoản chứa cụm từ hay gặp trong kịch bản lừa đảo: "
                + ", ".join(matched_display)
                + "."
            )

    # 4. Giao dịch gắn với một hồ sơ nghi vấn đang ở mức check hoặc danger
    resolved_case = linked_case
    if resolved_case is None and case_id and db is not None and device_id:
        resolved_case = get_case_for_device(db, case_id, device_id)
    if resolved_case is not None and resolved_case.risk_level in {"check", "danger"}:
        reasons.append(
            f"Giao dịch gắn với hồ sơ nghi vấn đang ở mức rủi ro {resolved_case.risk_level}."
        )

    # 5. Số tài khoản nhận đã xuất hiện trong ít nhất 1 hồ sơ rủi ro khác
    if db is not None:
        seen_count = count_other_risky_cases_for_account(
            db, recipient_account, exclude_case_id=case_id
        )
        if seen_count > 0:
            reasons.append(
                f"Số tài khoản nhận đã xuất hiện trong {seen_count} hồ sơ nghi vấn khác do người dùng báo."
            )

    return len(reasons) > 0, reasons
