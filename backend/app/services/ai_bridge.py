"""Cầu nối gọi module ai/ ở thư mục gốc repo, chạy được từ cả backend/ lẫn gốc repo."""

from __future__ import annotations

from typing import Any

from app.config import ensure_repo_root_in_path
from app.errors import AppError

ensure_repo_root_in_path()


def load_ai_analyze_module():
    """Import động module ai.analyze sau khi đã đưa gốc repo vào sys.path."""
    ensure_repo_root_in_path()
    try:
        from ai import analyze as ai_analyze  # type: ignore[import-not-found]
    except Exception as exc:  # noqa: BLE001
        raise AppError(503, "AI_UNAVAILABLE") from exc
    return ai_analyze


def run_analyze_evidence(
    *,
    image_bytes: bytes | None = None,
    text: str | None = None,
    case_summary: str | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    """Gọi ai.analyze.analyze_evidence và ánh xạ AITimeout/AIError sang AppError."""
    ai_analyze = load_ai_analyze_module()
    try:
        return ai_analyze.analyze_evidence(
            image_bytes=image_bytes,
            text=text,
            case_summary=case_summary,
            model=model,
        )
    except ai_analyze.AITimeout as exc:
        raise AppError(504, "AI_TIMEOUT") from exc
    except ai_analyze.AIError as exc:
        raise AppError(503, "AI_UNAVAILABLE") from exc

