"""Cầu nối gọi module ai/ ở thư mục gốc repo, chạy được từ cả backend/ lẫn gốc repo."""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from typing import Any

from app.config import ensure_repo_root_in_path
from app.errors import AppError
from app.services.metrics import MetricSource, MetricStatus, ai_metrics

ensure_repo_root_in_path()

AI_TIMEOUT_SECONDS = 55.0
logger = logging.getLogger("backend.ai_bridge")


def _record_cp1_metric(
    *,
    source: MetricSource,
    status: MetricStatus,
    started: float,
    cancel_metrics: threading.Event | None = None,
) -> None:
    if cancel_metrics is not None and cancel_metrics.is_set():
        return
    ai_metrics.record(
        checkpoint="cp1",
        source=source,
        status=status,
        duration_ms=(time.monotonic() - started) * 1000.0,
    )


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
    _cancel_metrics: threading.Event | None = None,
) -> dict[str, Any]:
    """Gọi ai.analyze.analyze_evidence và ánh xạ AITimeout/AIError sang AppError."""
    started = time.monotonic()
    try:
        ai_analyze = load_ai_analyze_module()
    except AppError:
        _record_cp1_metric(
            source="primary",
            status="error",
            started=started,
            cancel_metrics=_cancel_metrics,
        )
        raise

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
        _record_cp1_metric(
            source="primary",
            status="timeout",
            started=started,
            cancel_metrics=_cancel_metrics,
        )
        raise AppError(504, "AI_TIMEOUT") from exc
    except ai_analyze.ImageUnreadable as exc:
        logger.warning("AI analyze_evidence rejected unreadable image (%s)", type(exc).__name__)
        raise AppError(422, "IMAGE_UNREADABLE") from exc
    except ai_analyze.AIError as exc:
        logger.warning("AI analyze_evidence failed (%s)", type(exc).__name__)
        _record_cp1_metric(
            source="primary",
            status="error",
            started=started,
            cancel_metrics=_cancel_metrics,
        )
        raise AppError(503, "AI_UNAVAILABLE") from exc

    is_fallback = isinstance(result, dict) and result.get("analysis_source") == "fallback"
    if is_fallback:
        logger.warning(
            "fallback checkpoint=cp1 type=fallback_model secs=%.2f",
            time.monotonic() - started,
        )
    _record_cp1_metric(
        source="fallback" if is_fallback else "primary",
        status="ok",
        started=started,
        cancel_metrics=_cancel_metrics,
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
    cancel_metrics = threading.Event()
    started = time.monotonic()
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(
                run_analyze_evidence,
                image_bytes=image_bytes,
                text=text,
                case_summary=case_summary,
                model=model,
                fallback_model=fallback_model,
                _cancel_metrics=cancel_metrics,
            ),
            timeout=timeout,
        )
    except (asyncio.TimeoutError, TimeoutError) as exc:
        cancel_metrics.set()
        _record_cp1_metric(source="primary", status="timeout", started=started)
        logger.warning("AI analyze_evidence exceeded %.1fs deadline", timeout)
        raise AppError(504, "AI_TIMEOUT") from exc
