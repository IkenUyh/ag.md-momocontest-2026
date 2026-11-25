"""Router kiểm tra trạng thái hệ thống và phục vụ ảnh đã lưu (miễn X-Device-Id)."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import FileResponse

from app import config
from app.errors import AppError
from app.schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Endpoint kiểm tra trạng thái cho Render và frontend."""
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

