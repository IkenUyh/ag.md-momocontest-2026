"""Điểm khởi chạy ứng dụng FastAPI: gắn CORS, xử lý lỗi toàn cục và các router."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import SessionLocal, init_db
from app.errors import register_exception_handlers
from app.routers import cases, health, ops, share, transfers
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_demo_data(db)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="MoMo Anti-Scam Assistant API",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["X-Device-Id", "Content-Type", "Accept"],
    )

    register_exception_handlers(app)

    app.include_router(health.router)
    app.include_router(cases.router)
    app.include_router(transfers.router)
    app.include_router(share.router)
    app.include_router(ops.router)

    return app


app = create_app()

