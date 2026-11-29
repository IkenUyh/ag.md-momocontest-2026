"""Cầu nối gọi module ai/ ở thư mục gốc repo, chạy được từ cả backend/ lẫn gốc repo."""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from app.config import ensure_repo_root_in_path
from app.errors import AppError

ensure_repo_root_in_path()

AI_TIMEOUT_SECONDS = 55.0
logger = logging.getLogger("backend.ai_bridge")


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
    fallback_model: str | None = None,
) -> dict[str, Any]:
    """Gọi ai.analyze.analyze_evidence và ánh xạ AITimeout/AIError sang AppError."""
    ai_analyze = load_ai_analyze_module()
    started = time.monotonic()
    try:
        result = ai_analyze.analyze_evidence(
            image_bytes=image_bytes,
            text=text,
            case_summary=case_summary,
            model=model,
            fallback_model=fallback_model,
        )
    except (ai_analyze.AITimeout, TimeoutError) as exc:
        logger.warning("AI analyze_evidence timed out (%s)", type(exc).__name__)
        raise AppError(504, "AI_TIMEOUT") from exc
    except ai_analyze.ImageUnreadable as exc:
        logger.warning("AI analyze_evidence rejected unreadable image (%s)", type(exc).__name__)
        raise AppError(422, "IMAGE_UNREADABLE") from exc
    except ai_analyze.AIError as exc:
        logger.warning("AI analyze_evidence failed (%s)", type(exc).__name__)
        raise AppError(503, "AI_UNAVAILABLE") from exc

    if isinstance(result, dict) and result.get("analysis_source") == "fallback":
        logger.warning(
            "fallback checkpoint=cp1 type=fallback_model secs=%.2f",
            time.monotonic() - started,
        )
    return result


async def run_analyze_evidence_async(
    *,
    image_bytes: bytes | None = None,
    text: str | None = None,
    case_summary: str | None = None,
    model: str | None = None,
    fallback_model: str | None = None,
    timeout_seconds: float | None = None,
) -> dict[str, Any]:
    """Chạy analyze_evidence trong threadpool kèm giới hạn thời gian 55 giây."""
    timeout = AI_TIMEOUT_SECONDS if timeout_seconds is None else timeout_seconds
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(
                run_analyze_evidence,
                image_bytes=image_bytes,
                text=text,
                case_summary=case_summary,
                model=model,
                fallback_model=fallback_model,
            ),
            timeout=timeout,
        )
    except (asyncio.TimeoutError, TimeoutError) as exc:
        logger.warning("AI analyze_evidence exceeded %.1fs deadline", timeout)
        raise AppError(504, "AI_TIMEOUT") from exc
