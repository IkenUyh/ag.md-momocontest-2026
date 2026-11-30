"""Nhận ra chiêu cô lập nạn nhân: dặn giữ bí mật, cấm báo người nhà, dọa nếu báo công an.

Đây là luật cứng, không gọi AI, để kết quả ổn định và giải thích được. Có ba nguồn:
- hồ sơ đã tới bước cô lập của kịch bản (ISOLATION_STEPS);
- tin nhắn của kẻ gian hoặc câu bị AI đánh dấu có lời dặn giữ bí mật;
- câu người dùng trả lời CP2 cho biết họ bị dặn không kể với ai.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from typing import Any, Literal

IsolationReason = Literal["step", "message", "answer"]

# Bước mà kịch bản dùng chiêu cô lập, theo ai/scenarios/*.json
ISOLATION_STEPS: dict[str, int] = {
    "gia-danh-cong-an": 3,  # Đe dọa, ép giữ bí mật
    "tinh-cam-qua-mang": 5,  # Dặn giữ bí mật với người thân
    "bat-coc-online": 2,  # Cô lập người con khỏi gia đình
}

_PEOPLE = r"(ai|người nhà|gia đình|người thân|vợ|chồng|con|bố|mẹ|ba|má|anh chị em|bạn bè|ngân hàng|công an)"
_PATTERNS = [
    rf"không (được |nên |cần )?(kể|nói|tiết lộ|báo|cho)( \w+){{0,3}} (với |cho )?{_PEOPLE}",
    r"giữ (bí mật|kín)",
    r"\bbí mật\b",
    r"điều tra mật",
    r"báo (công an|cho ai|người nhà)[^.!?\n]{0,30}(thì|là|sẽ)",
    r"(không được|đừng) (tắt máy|cúp máy|rời máy)",
    r"(thuê|ở) (phòng )?khách sạn một mình",
]
_REGEX = re.compile("|".join(f"(?:{p})" for p in _PATTERNS), re.IGNORECASE)
_TACTIC = re.compile(r"cô lập|bí mật", re.IGNORECASE)

# Câu trả lời gợi ý ở CP2 có ý "không": không tính là bị dặn giữ bí mật
_NEGATIVE_ANSWER = re.compile(r"^\s*(không|chưa|không có)\b", re.IGNORECASE)


def _first_match(texts: Iterable[str]) -> str | None:
    for text in texts:
        if text and _REGEX.search(text):
            return text.strip()
    return None


def detect_isolation(
    *,
    scenario_id: str | None,
    step_index: int | None,
    analysis: dict[str, Any] | None = None,
    answers: Iterable[str] = (),
) -> dict[str, Any] | None:
    """Trả {reason, quote, scenario_id, step_index} nếu thấy chiêu cô lập, không thì None.

    Ưu tiên câu trích được (tin nhắn, câu trả lời) vì người dùng nhận ra lời của chính họ hoặc
    của kẻ gian dễ hơn tên bước.
    """
    analysis = analysis or {}

    flagged = analysis.get("flagged_sentences") or []
    tactic_quote = next(
        (f.get("quote") for f in flagged if _TACTIC.search(str(f.get("tactic", "")))),
        None,
    )
    other_lines = [
        str(m.get("text", ""))
        for m in analysis.get("messages") or []
        if m.get("sender") == "other"
    ]
    quote = tactic_quote or _first_match([*(str(f.get("quote", "")) for f in flagged), *other_lines])
    if quote:
        return {"reason": "message", "quote": quote[:200], "scenario_id": scenario_id, "step_index": step_index}

    answer = _first_match(a for a in answers if a and not _NEGATIVE_ANSWER.match(a))
    if answer:
        return {"reason": "answer", "quote": answer[:200], "scenario_id": scenario_id, "step_index": step_index}

    needed = ISOLATION_STEPS.get(scenario_id or "")
    if needed is not None and step_index is not None and step_index >= needed:
        return {"reason": "step", "quote": None, "scenario_id": scenario_id, "step_index": step_index}
    return None


def _loads(raw: str | None) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def isolation_alert(case: Any | None, *, answers: Iterable[str] = ()) -> dict[str, Any] | None:
    """Dữ liệu cho schema IsolationAlert từ một hồ sơ (CaseModel, có thể None) và câu trả lời CP2."""
    scenario = _loads(case.scenario_json) if case is not None else None
    step = _loads(case.current_step_json) if case is not None else None
    analysis = _loads(case.analysis_json) if case is not None else None
    found = detect_isolation(
        scenario_id=(scenario or {}).get("id"),
        step_index=(step or {}).get("index"),
        analysis=analysis,
        answers=answers,
    )
    if found is None:
        return None
    return {"reason": found["reason"], "quote": found["quote"], "step": step}
