"""Nghiệp vụ gộp phân tích bằng chứng và dựng dòng thời gian cho hồ sơ."""

from __future__ import annotations

import json
from typing import Any

from app.models import EvidenceModel
from app.schemas import TimelineItem
from app.services.masking import dedupe_preserve_order

RISK_ORDER: dict[str, int] = {"safe": 0, "check": 1, "danger": 2}


def max_risk(first: str, second: str) -> str:
    return first if RISK_ORDER.get(first, 0) >= RISK_ORDER.get(second, 0) else second


def compute_max_amount(analysis: dict[str, Any] | None, current_max: int | None = None) -> int | None:
    amounts: list[int] = []
    if current_max is not None:
        amounts.append(current_max)
    if analysis:
        for val in (analysis.get("entities") or {}).get("amounts") or []:
            if isinstance(val, int) and val > 0:
                amounts.append(val)
    return max(amounts) if amounts else None


def merge_analysis(prev: dict[str, Any] | None, new: dict[str, Any]) -> dict[str, Any]:
    """Gộp phân tích của bằng chứng mới vào phân tích tổng hợp của hồ sơ."""
    if not prev:
        return {
            "messages": list(new.get("messages") or []),
            "entities": {
                "amounts": list((new.get("entities") or {}).get("amounts") or []),
                "accounts": dedupe_preserve_order(list((new.get("entities") or {}).get("accounts") or [])),
                "links": dedupe_preserve_order(list((new.get("entities") or {}).get("links") or [])),
                "phones": dedupe_preserve_order(list((new.get("entities") or {}).get("phones") or [])),
            },
            "scenario": new.get("scenario"),
            "current_step": new.get("current_step"),
            "next_step_prediction": new.get("next_step_prediction"),
            "flagged_sentences": list(new.get("flagged_sentences") or []),
            "risk_level": new.get("risk_level", "safe"),
            "advice": dedupe_preserve_order(list(new.get("advice") or [])),
            "verification_question": new.get("verification_question"),
            "link_checks": list(new.get("link_checks") or []),
        }

    prev_entities = prev.get("entities") or {}
    new_entities = new.get("entities") or {}

    amounts: list[int] = []
    for amt in [*(prev_entities.get("amounts") or []), *(new_entities.get("amounts") or [])]:
        if isinstance(amt, int) and amt not in amounts:
            amounts.append(amt)

    accounts = dedupe_preserve_order(
        [*(prev_entities.get("accounts") or []), *(new_entities.get("accounts") or [])]
    )
    links = dedupe_preserve_order(
        [*(prev_entities.get("links") or []), *(new_entities.get("links") or [])]
    )
    phones = dedupe_preserve_order(
        [*(prev_entities.get("phones") or []), *(new_entities.get("phones") or [])]
    )

    risk = max_risk(prev.get("risk_level", "safe"), new.get("risk_level", "safe"))
    scenario = new.get("scenario") or prev.get("scenario")

    prev_step = prev.get("current_step")
    new_step = new.get("current_step")
    if new_step and (not prev_step or new_step.get("index", 0) >= prev_step.get("index", 0)):
        current_step = new_step
    else:
        current_step = prev_step

    prev_advice = list(prev.get("advice") or [])
    new_advice = list(new.get("advice") or [])
    if new.get("risk_level") == "safe" and prev_advice:
        merged_advice = prev_advice
    else:
        merged_advice = dedupe_preserve_order([*prev_advice, *new_advice])

    seen_links: set[str] = set()
    merged_link_checks: list[dict[str, Any]] = []
    for lc in [*(prev.get("link_checks") or []), *(new.get("link_checks") or [])]:
        url = lc.get("url", "")
        if url and url not in seen_links:
            seen_links.add(url)
            merged_link_checks.append(lc)

    return {
        "messages": [*(prev.get("messages") or []), *(new.get("messages") or [])],
        "entities": {
            "amounts": amounts,
            "accounts": accounts,
            "links": links,
            "phones": phones,
        },
        "scenario": scenario,
        "current_step": current_step,
        "next_step_prediction": new.get("next_step_prediction") or prev.get("next_step_prediction"),
        "flagged_sentences": [
            *(prev.get("flagged_sentences") or []),
            *(new.get("flagged_sentences") or []),
        ],
        "risk_level": risk,
        "advice": merged_advice,
        "verification_question": new.get("verification_question")
        or prev.get("verification_question"),
        "link_checks": merged_link_checks,
    }


def build_timeline(evidences: list[EvidenceModel]) -> list[TimelineItem]:
    """Dựng dòng thời gian từ danh sách bằng chứng của hồ sơ."""
    items: list[TimelineItem] = []
    for ev in evidences:
        data = json.loads(ev.analysis_json)
        quotes = [
            str(f.get("quote", ""))
            for f in (data.get("flagged_sentences") or [])
            if f.get("quote")
        ]
        fallback_step = (data.get("current_step") or {}).get("index")
        for msg in data.get("messages") or []:
            text = str(msg.get("text", ""))
            step_index = msg.get("step_index")
            if step_index is None:
                step_index = fallback_step
            items.append(
                TimelineItem(
                    evidence_id=ev.id,
                    sender=msg.get("sender", "other"),
                    text=text,
                    sent_at=msg.get("sent_at"),
                    step_index=step_index,
                    flagged=any(q in text for q in quotes),
                )
            )
    return items

