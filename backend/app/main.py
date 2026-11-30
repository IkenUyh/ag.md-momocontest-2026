"""Điểm khởi chạy ứng dụng FastAPI: gắn CORS, xử lý lỗi toàn cục, các router và tác vụ dọn ảnh."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import config
from app.db import SessionLocal, init_db
from app.errors import register_exception_handlers
from app.models import settle_due_transfers
from app.routers import cases, health, lookup, ops, scenarios, share, transfers
from app.seed import seed_demo_data
from app.services.cleanup import cleanup_expired_images

logger = logging.getLogger("backend.main")


def _run_image_cleanup_once() -> int:
    with SessionLocal() as db:
        return cleanup_expired_images(db)


async def _periodic_image_cleanup(stop_event: asyncio.Event) -> None:
    """Chạy dọn ảnh định kỳ mỗi ngày một lần trong suốt vòng đời ứng dụng."""
    while not stop_event.is_set():
        interval = max(1, config.settings.image_cleanup_interval_seconds)
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval)
            break
        except asyncio.TimeoutError:
            pass

        try:
            await asyncio.to_thread(_run_image_cleanup_once)
        except Exception as exc:
            logger.warning("Tác vụ dọn ảnh định kỳ gặp lỗi %s", type(exc).__name__)


def _run_settle_due_transfers_once() -> int:
    with SessionLocal() as db:
        return settle_due_transfers(db)


async def _periodic_settle_due_transfers(stop_event: asyncio.Event) -> None:
    """Chốt định kỳ các giao dịch chuyển chậm đã quá hạn sang trạng thái sent."""
    while not stop_event.is_set():
        interval = max(0.01, float(config.settings.delayed_transfer_settle_interval_seconds))
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval)
            break
        except asyncio.TimeoutError:
            pass

        try:
            await asyncio.to_thread(_run_settle_due_transfers_once)
        except Exception as exc:
            logger.warning("Tác vụ chốt chuyển chậm gặp lỗi %s", type(exc).__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_demo_data(db)

    try:
        _run_image_cleanup_once()
    except Exception as exc:
        logger.warning("Dọn ảnh lúc khởi động gặp lỗi %s", type(exc).__name__)

    try:
        _run_settle_due_transfers_once()
    except Exception as exc:
        logger.warning("Chốt chuyển chậm lúc khởi động gặp lỗi %s", type(exc).__name__)

    stop_event = asyncio.Event()
    cleanup_task = asyncio.create_task(_periodic_image_cleanup(stop_event))
    settle_task = asyncio.create_task(_periodic_settle_due_transfers(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        cleanup_task.cancel()
        settle_task.cancel()
        with suppress(asyncio.CancelledError):
            await cleanup_task
        with suppress(asyncio.CancelledError):
            await settle_task


def create_app() -> FastAPI:
    app = FastAPI(
        title="MoMo Anti-Scam Assistant API",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["X-Device-Id", "Content-Type", "Accept"],
    )

    register_exception_handlers(app)

    app.include_router(health.router)
    app.include_router(cases.router)
    app.include_router(transfers.router)
    app.include_router(share.router)
    app.include_router(ops.router)
    app.include_router(scenarios.router)
    app.include_router(lookup.router)

    return app


app = create_app()

