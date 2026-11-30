"""Nghiệp vụ gộp phân tích bằng chứng, dựng dòng thời gian và tóm tắt hồ sơ cho AI."""

from __future__ import annotations

import json
import re
import secrets
import time
from typing import Any

from sqlalchemy.orm import Session

from app.models import (
    CaseModel,
    EvidenceModel,
    PredictionModel,
    list_own_cases_for_device,
    list_pending_predictions_for_case,
    transfer_accounts_for_cases,
)
from app.rules_loader import normalize_account
from app.schemas import TimelineItem
from app.services.masking import dedupe_preserve_order

RISK_ORDER: dict[str, int] = {"safe": 0, "check": 1, "danger": 2}
LINK_VERDICT_ORDER: dict[str, int] = {"unknown": 0, "safe": 1, "suspicious": 2, "dangerous": 3}

_RISK_LABELS: dict[str, str] = {
    "safe": "An toàn",
    "check": "Cần kiểm tra",
    "danger": "Nguy hiểm",
}


def max_risk(first: str, second: str) -> str:
    return first if RISK_ORDER.get(first, 0) >= RISK_ORDER.get(second, 0) else second


def _is_positive_int(val: Any) -> bool:
    return isinstance(val, int) and not isinstance(val, bool) and val > 0


def _is_valid_step(step: Any) -> bool:
    if not isinstance(step, dict):
        return False
    index = step.get("index")
    total = step.get("total")
    name = step.get("name")
    if isinstance(index, bool) or not isinstance(index, int):
        return False
    if isinstance(total, bool) or not isinstance(total, int):
        return False
    if not isinstance(name, str) or not name.strip():
        return False
    return 1 <= index <= total


def _dedupe_amounts(values: list[Any]) -> list[int]:
    seen: set[int] = set()
    result: list[int] = []
    for val in values:
        if _is_positive_int(val) and val not in seen:
            seen.add(val)
            result.append(val)
    return result


def _dedupe_contact_values(values: list[Any]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for val in values:
        if not isinstance(val, str):
            continue
        cleaned = val.strip()
        if not cleaned:
            continue
        key = "".join(cleaned.split()).casefold()
        if key not in seen:
            seen.add(key)
            result.append(cleaned)
    return result


def _normalize_text(text: str) -> str:
    return " ".join(text.split()).casefold()


def _dedupe_flagged_sentences(items: list[Any]) -> list[dict[str, Any]]:
    seen: set[tuple[str, ...]] = set()
    result: list[dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        quote = str(item.get("quote") or "").strip()
        tactic = str(item.get("tactic") or "").strip()
        explanation = str(item.get("explanation") or "").strip()
        key = (_normalize_text(quote),) if quote else (_normalize_text(tactic), _normalize_text(explanation))
        if not any(key) or key in seen:
            continue
        seen.add(key)
        result.append({"quote": quote, "tactic": tactic, "explanation": explanation})
    return result


def _dedupe_link_checks(items: list[Any]) -> list[dict[str, Any]]:
    index_by_url: dict[str, int] = {}
    result: list[dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        url = str(item.get("url") or "").strip()
        if not url:
            continue
        verdict = str(item.get("verdict") or "unknown")
        reason = str(item.get("reason") or "")
        entry = {"url": url, "verdict": verdict, "reason": reason}
        if url not in index_by_url:
            index_by_url[url] = len(result)
            result.append(entry)
            continue
        pos = index_by_url[url]
        existing = result[pos]
        if LINK_VERDICT_ORDER.get(verdict, 0) > LINK_VERDICT_ORDER.get(existing.get("verdict", "unknown"), 0):
            result[pos] = entry
    return result


def _select_scenario_and_step(
    prev_scenario: dict[str, Any] | None,
    prev_step: dict[str, Any] | None,
    new_scenario: dict[str, Any] | None,
    new_step: dict[str, Any] | None,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str]:
    valid_prev_step = dict(prev_step) if _is_valid_step(prev_step) else None
    valid_new_step = dict(new_step) if _is_valid_step(new_step) else None

    if new_scenario and not prev_scenario:
        return dict(new_scenario), valid_new_step, "new"
    if prev_scenario and not new_scenario:
        return dict(prev_scenario), valid_prev_step, "prev"
    if not prev_scenario and not new_scenario:
        return None, None, "none"

    assert prev_scenario is not None and new_scenario is not None
    prev_conf = float(prev_scenario.get("confidence", 0.0) or 0.0)
    new_conf = float(new_scenario.get("confidence", 0.0) or 0.0)

    if prev_scenario.get("id") == new_scenario.get("id"):
        chosen_scenario = {**new_scenario, "confidence": max(prev_conf, new_conf)}
        if valid_new_step and (
            not valid_prev_step or valid_new_step["index"] >= valid_prev_step["index"]
        ):
            chosen_step = valid_new_step
        else:
            chosen_step = valid_prev_step
        return chosen_scenario, chosen_step, "same"

    if new_conf >= prev_conf:
        return dict(new_scenario), valid_new_step, "new"
    return dict(prev_scenario), valid_prev_step, "prev"


def compute_max_amount(analysis: dict[str, Any] | None, current_max: int | None = None) -> int | None:
    """Tính số tiền lớn nhất (nguyên dương) xuất hiện trong hồ sơ."""
    amounts: list[int] = []
    if _is_positive_int(current_max):
        amounts.append(current_max)  # type: ignore[arg-type]
    if analysis:
        for val in (analysis.get("entities") or {}).get("amounts") or []:
            if _is_positive_int(val):
                amounts.append(val)
    return max(amounts) if amounts else None


def merge_analysis(prev: dict[str, Any] | None, new: dict[str, Any]) -> dict[str, Any]:
    """Gộp phân tích của bằng chứng mới vào phân tích tổng hợp của hồ sơ."""
    base = prev or {}
    prev_entities = base.get("entities") or {}
    new_entities = new.get("entities") or {}

    amounts = _dedupe_amounts(
        [*(prev_entities.get("amounts") or []), *(new_entities.get("amounts") or [])]
    )
    accounts = _dedupe_contact_values(
        [*(prev_entities.get("accounts") or []), *(new_entities.get("accounts") or [])]
    )
    links = dedupe_preserve_order(
        [*(prev_entities.get("links") or []), *(new_entities.get("links") or [])]
    )
    phones = _dedupe_contact_values(
        [*(prev_entities.get("phones") or []), *(new_entities.get("phones") or [])]
    )

    risk = max_risk(str(base.get("risk_level", "safe")), str(new.get("risk_level", "safe")))
    scenario, current_step, source = _select_scenario_and_step(
        base.get("scenario"),
        base.get("current_step"),
        new.get("scenario"),
        new.get("current_step"),
    )

    at_final_step = (
        current_step is not None
        and isinstance(current_step.get("index"), int)
        and isinstance(current_step.get("total"), int)
        and current_step["index"] >= current_step["total"]
    )
    if at_final_step:
        next_step_prediction = None
        if source == "prev":
            verification_question = base.get("verification_question") or new.get("verification_question")
        else:
            verification_question = new.get("verification_question") or base.get("verification_question")
    elif source == "prev":
        next_step_prediction = base.get("next_step_prediction") or new.get("next_step_prediction")
        verification_question = base.get("verification_question") or new.get("verification_question")
    else:
        next_step_prediction = new.get("next_step_prediction") or base.get("next_step_prediction")
        verification_question = new.get("verification_question") or base.get("verification_question")

    prev_advice = dedupe_preserve_order(list(base.get("advice") or []))
    new_advice = dedupe_preserve_order(list(new.get("advice") or []))
    if prev_advice and new.get("risk_level") == "safe":
        merged_advice = prev_advice
    else:
        merged_advice = dedupe_preserve_order([*prev_advice, *new_advice])

    flagged_sentences = _dedupe_flagged_sentences(
        [*(base.get("flagged_sentences") or []), *(new.get("flagged_sentences") or [])]
    )
    link_checks = _dedupe_link_checks(
        [*(base.get("link_checks") or []), *(new.get("link_checks") or [])]
    )

    return {
        "messages": [*(base.get("messages") or []), *(new.get("messages") or [])],
        "entities": {
            "amounts": amounts,
            "accounts": accounts,
            "links": links,
            "phones": phones,
        },
        "scenario": scenario,
        "current_step": current_step,
        "next_step_prediction": next_step_prediction,
        "flagged_sentences": flagged_sentences,
        "risk_level": risk,
        "advice": merged_advice,
        "verification_question": verification_question,
        "link_checks": link_checks,
        "analysis_source": new.get("analysis_source", "primary"),
    }


def build_timeline(evidences: list[EvidenceModel]) -> list[TimelineItem]:
    """Dựng dòng thời gian từ danh sách bằng chứng của hồ sơ theo đúng thứ tự thêm vào."""
    parsed_evidences: list[tuple[str, dict[str, Any]]] = []
    all_quotes: list[str] = []
    for ev in evidences:
        data = json.loads(ev.analysis_json)
        parsed_evidences.append((ev.id, data))
        for item in data.get("flagged_sentences") or []:
            quote = str(item.get("quote") or "").strip()
            if quote:
                all_quotes.append(quote)

    normalized_quotes = [_normalize_text(q) for q in all_quotes if _normalize_text(q)]

    items: list[TimelineItem] = []
    for ev_id, data in parsed_evidences:
        for msg in data.get("messages") or []:
            text = str(msg.get("text") or "")
            norm_text = _normalize_text(text)
            is_flagged = any(q in text for q in all_quotes) or any(
                nq in norm_text for nq in normalized_quotes
            )
            items.append(
                TimelineItem(
                    evidence_id=ev_id,
                    sender=msg.get("sender", "other"),
                    text=text,
                    sent_at=msg.get("sent_at"),
                    step_index=msg.get("step_index"),
                    flagged=is_flagged,
                )
            )
    return items


def build_case_summary(
    case: CaseModel,
    evidences: list[EvidenceModel] | None = None,
    *,
    max_messages: int = 6,
    max_chars: int = 1500,
) -> str | None:
    """Dựng tóm tắt ngắn gọn của hồ sơ từ các bằng chứng trước đó để truyền cho AI."""
    analysis: dict[str, Any] = json.loads(case.analysis_json) if case.analysis_json else {}
    scenario = analysis.get("scenario") or (
        json.loads(case.scenario_json) if case.scenario_json else None
    )
    current_step = analysis.get("current_step") or (
        json.loads(case.current_step_json) if case.current_step_json else None
    )

    ev_messages: list[dict[str, Any]] = []
    if evidences:
        for ev in evidences:
            ev_data = json.loads(ev.analysis_json)
            ev_messages.extend(ev_data.get("messages") or [])
    else:
        ev_messages = list(analysis.get("messages") or [])

    if not analysis and not scenario and not current_step and not ev_messages:
        return None

    parts: list[str] = []
    if scenario:
        conf = scenario.get("confidence")
        conf_note = f", độ tin cậy {conf:.2f}" if isinstance(conf, (int, float)) else ""
        parts.append(
            f"Kịch bản hiện tại: {scenario.get('name')} ({scenario.get('id')}{conf_note})"
        )
    if current_step:
        parts.append(
            f"Bước hiện tại: {current_step.get('index')}/{current_step.get('total')} - {current_step.get('name')}"
        )

    if analysis.get("next_step_prediction"):
        parts.append(f"Dự đoán bước tiếp theo đã báo cho người dùng: {analysis['next_step_prediction']}")
    if analysis.get("verification_question"):
        parts.append(f"Câu kiểm chứng đã gợi ý: {analysis['verification_question']}")

    risk_level = analysis.get("risk_level") or case.risk_level
    if risk_level in {"check", "danger"}:
        parts.append(f"Mức rủi ro đã ghi nhận: {_RISK_LABELS.get(risk_level, risk_level)}")

    entities = analysis.get("entities") or {}
    entity_notes: list[str] = []
    amounts = [a for a in (entities.get("amounts") or []) if _is_positive_int(a)][:5]
    if amounts:
        entity_notes.append("Số tiền: " + ", ".join(f"{a:,}đ".replace(",", ".") for a in amounts))
    accounts = list(entities.get("accounts") or [])[:5]
    if accounts:
        entity_notes.append("Tài khoản: " + ", ".join(str(x) for x in accounts))
    phones = list(entities.get("phones") or [])[:5]
    if phones:
        entity_notes.append("SĐT: " + ", ".join(str(x) for x in phones))
    links = list(entities.get("links") or [])[:5]
    if links:
        entity_notes.append("Link: " + ", ".join(str(x) for x in links))
    if entity_notes:
        parts.append("Thực thể đã gặp: " + "; ".join(entity_notes))

    if ev_messages:
        recent_lines: list[str] = []
        for msg in ev_messages[-max_messages:]:
            sender_label = "Người dùng" if msg.get("sender") == "me" else "Đối phương"
            text_clean = " ".join(str(msg.get("text") or "").split())
            if len(text_clean) > 160:
                text_clean = text_clean[:157] + "..."
            if text_clean:
                recent_lines.append(f"- {sender_label}: {text_clean}")
        if recent_lines:
            parts.append("Tin nhắn gần nhất:\n" + "\n".join(recent_lines))

    if not parts:
        return None
    summary = "\n".join(parts)
    if len(summary) > max_chars:
        summary = summary[: max_chars - 3] + "..."
    return summary


def _extract_case_scenario_step(case: CaseModel | None) -> tuple[str | None, int | None]:
    if case is None:
        return None, None
    scenario_id: str | None = None
    if case.scenario_json:
        try:
            scn = json.loads(case.scenario_json)
            if isinstance(scn, dict) and scn.get("id"):
                scenario_id = str(scn["id"]).strip() or None
        except ValueError:
            pass
    step_index: int | None = None
    if case.current_step_json:
        try:
            step = json.loads(case.current_step_json)
            if _is_valid_step(step):
                step_index = int(step["index"])
        except ValueError:
            pass
    return scenario_id, step_index


def update_predictions_for_evidence(
    db: Session,
    *,
    case_id: str,
    evidence_id: str,
    analysis: dict[str, Any],
    ts: str,
) -> PredictionModel | None:
    """Cập nhật trạng thái các dự đoán pending theo bằng chứng mới và sinh dự đoán mới nếu chưa phải bước cuối."""
    if analysis.get("analysis_source") == "fallback":
        # Kết quả model dự phòng hay sai bước, không dùng để chấm hay tạo dự đoán
        return None
    ev_scenario = analysis.get("scenario")
    ev_scenario_id = (
        str(ev_scenario["id"]).strip()
        if isinstance(ev_scenario, dict) and ev_scenario.get("id")
        else None
    )
    ev_step = analysis.get("current_step")
    ev_step_valid = _is_valid_step(ev_step)
    ev_step_index = int(ev_step["index"]) if ev_step_valid else None
    ev_step_total = int(ev_step["total"]) if ev_step_valid else None

    pending_rows = list_pending_predictions_for_case(db, case_id)
    for pred in pending_rows:
        if (
            ev_scenario_id is not None
            and ev_step_index is not None
            and ev_scenario_id == pred.scenario_id
            and ev_step_index == pred.predicted_step_index
        ):
            pred.status = "confirmed"
            pred.confirmed_by_evidence_id = evidence_id
            pred.confirmed_at = ts
        elif (
            (ev_scenario_id is not None and ev_scenario_id != pred.scenario_id)
            or (
                ev_scenario_id == pred.scenario_id
                and ev_step_index is not None
                and ev_step_index > pred.predicted_step_index
            )
        ):
            pred.status = "missed"

    pred_text = str(analysis.get("next_step_prediction") or "").strip()
    if (
        ev_scenario_id is None
        or ev_step_index is None
        or ev_step_total is None
        or ev_step_index >= ev_step_total
        or not pred_text
    ):
        return None

    target_step_index = ev_step_index + 1
    # Không chèn dự đoán trùng hoặc lùi bước so với dự đoán pending đang chờ / bước hiện tại của hồ sơ
    if any(
        pred.status == "pending"
        and pred.scenario_id == ev_scenario_id
        and pred.predicted_step_index >= target_step_index
        for pred in pending_rows
    ):
        return None

    case_scenario_id, case_step_index = _extract_case_scenario_step(db.get(CaseModel, case_id))
    if (
        case_scenario_id == ev_scenario_id
        and case_step_index is not None
        and case_step_index > ev_step_index
    ):
        return None

    new_pred = PredictionModel(
        id=f"pred-{time.time_ns():019d}-{secrets.token_hex(4)}",
        case_id=case_id,
        evidence_id=evidence_id,
        scenario_id=ev_scenario_id,
        predicted_step_index=target_step_index,
        text=pred_text,
        created_at=ts,
        status="pending",
        confirmed_by_evidence_id=None,
        confirmed_at=None,
    )
    db.add(new_pred)
    return new_pred


def find_case_by_account_for_device(
    db: Session,
    device_id: str,
    recipient_account: str,
) -> CaseModel | None:
    """Tìm hồ sơ của cùng thiết bị có chứa số tài khoản nhận trùng khớp (bỏ qua hồ sơ demo)."""
    target_norm = normalize_account(recipient_account)
    target_digits = re.sub(r"\D", "", recipient_account)
    if not target_norm and not target_digits:
        return None

    own_cases = list_own_cases_for_device(db, device_id)
    if not own_cases:
        return None

    tr_accounts = transfer_accounts_for_cases(db, [c.id for c in own_cases])
    for case in own_cases:
        candidates: list[str] = []
        if case.analysis_json:
            try:
                analysis = json.loads(case.analysis_json)
            except ValueError:
                analysis = {}
            candidates.extend((analysis.get("entities") or {}).get("accounts") or [])
        candidates.extend(tr_accounts.get(case.id, []))

        for raw_acc in candidates:
            if not isinstance(raw_acc, str) or not raw_acc.strip():
                continue
            acc_norm = normalize_account(raw_acc)
            acc_digits = re.sub(r"\D", "", raw_acc)
            if target_norm and acc_norm == target_norm:
                return case
            if len(target_digits) >= 6 and acc_digits == target_digits:
                return case
    return None
