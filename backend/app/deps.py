"""Dependency kiểm tra X-Device-Id và các giới hạn đầu vào."""

from __future__ import annotations

from fastapi import Header, UploadFile

from app.errors import AppError

MAX_DEVICE_ID_LENGTH = 128
MAX_TITLE_LENGTH = 80
MAX_ANSWER_LENGTH = 500
MAX_TEXT_CONTENT_LENGTH = 20_000
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

ALLOWED_IMAGE_CONTENT_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def require_device_id(
    x_device_id: str | None = Header(default=None, alias="X-Device-Id"),
) -> str:
    """Đọc và kiểm tra header X-Device-Id. Thiếu hoặc rỗng thì trả 400 MISSING_DEVICE_ID."""
    if x_device_id is None or not x_device_id.strip():
        raise AppError(400, "MISSING_DEVICE_ID")
    device_id = x_device_id.strip()
    if len(device_id) > MAX_DEVICE_ID_LENGTH:
        raise AppError(400, "MISSING_DEVICE_ID")
    return device_id


def detect_image_extension(data: bytes) -> str | None:
    """Nhận diện ảnh JPEG, PNG hoặc WebP theo magic bytes."""
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


async def read_and_validate_image(upload: UploadFile) -> tuple[bytes, str]:
    """Đọc ảnh tải lên, kiểm tra giới hạn 10 MB và định dạng JPEG/PNG/WebP theo magic bytes."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_IMAGE_BYTES:
            raise AppError(413, "FILE_TOO_LARGE")
        chunks.append(chunk)

    if total == 0:
        raise AppError(422, "VALIDATION_ERROR", "Ảnh tải lên đang trống. Bạn thử chọn lại nhé.")

    data = b"".join(chunks)
    ext = detect_image_extension(data)
    if ext is None:
        raise AppError(415, "UNSUPPORTED_FILE")

    return data, ext


def validate_text_content(content: str | None) -> str:
    """Kiểm tra nội dung văn bản, link hoặc QR không rỗng và nằm trong giới hạn."""
    if content is None or not content.strip():
        raise AppError(422, "VALIDATION_ERROR", "Nội dung bằng chứng không được để trống.")
    cleaned = content.strip()
    if len(cleaned) > MAX_TEXT_CONTENT_LENGTH:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            f"Nội dung quá dài (tối đa {MAX_TEXT_CONTENT_LENGTH} ký tự).",
        )
    return cleaned

