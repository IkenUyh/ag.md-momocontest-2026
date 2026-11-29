"""Router kiểm tra trạng thái hệ thống và phục vụ ảnh đã lưu (miễn X-Device-Id)."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import config
from app.db import get_db
from app.errors import AppError
from app.schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/", include_in_schema=False)
def root() -> dict[str, str]:
    """Trang gốc để mở thẳng địa chỉ backend không gặp lỗi 404 khó hiểu."""
    return {
        "service": "Second Look API",
        "status": "ok",
        "health": "/api/health",
        "docs": "/docs",
    }


@router.get("/api/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Endpoint kiểm tra trạng thái cho Docker healthcheck, frontend và kết nối cơ sở dữ liệu."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise AppError(500, "INTERNAL_ERROR", "Không kết nối được cơ sở dữ liệu.") from exc
    return HealthResponse(status="ok")


ALLOWED_UPLOAD_MEDIA_TYPES: dict[str, str] = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


@router.get("/api/uploads/{filename}")
def get_uploaded_image(filename: str) -> FileResponse:
    """Đọc ảnh người dùng đã đồng ý lưu (miễn kiểm tra X-Device-Id)."""
    # Chặn path traversal bằng cách chỉ chấp nhận tên file phẳng
    safe_name = Path(filename).name
    if safe_name != filename or not safe_name or safe_name.startswith("."):
        raise AppError(404, "CASE_NOT_FOUND", "Không tìm thấy ảnh yêu cầu.")

    upload_root = config.settings.upload_path
    target = (upload_root / safe_name).resolve()
    if upload_root not in target.parents or not target.is_file():
        raise AppError(404, "CASE_NOT_FOUND", "Không tìm thấy ảnh yêu cầu.")

    media_type = ALLOWED_UPLOAD_MEDIA_TYPES.get(target.suffix.lower())
    if media_type is None:
        raise AppError(404, "CASE_NOT_FOUND", "Không tìm thấy ảnh yêu cầu.")

    return FileResponse(
        target,
        media_type=media_type,
        headers={"X-Content-Type-Options": "nosniff"},
    )

