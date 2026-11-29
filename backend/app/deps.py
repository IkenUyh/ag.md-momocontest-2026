"""Dependency kiểm tra X-Device-Id và các giới hạn đầu vào."""

from __future__ import annotations

import struct
import zlib

from fastapi import Header, UploadFile

from app.errors import AppError

MAX_DEVICE_ID_LENGTH = 128
MAX_TITLE_LENGTH = 80
MAX_ANSWER_LENGTH = 500
MAX_TEXT_CONTENT_LENGTH = 20_000
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MIN_IMAGE_DIMENSION = 32
_MAX_PNG_DECOMPRESS_PIXELS = 25_000_000
_JPEG_SOF_MARKERS = frozenset(
    {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
)
_JPEG_NO_LENGTH_MARKERS = frozenset({0x01, 0xD0, 0xD1, 0xD2, 0xD3, 0xD4, 0xD5, 0xD6, 0xD7, 0xD8, 0xD9})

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


def _parse_png_dimensions(data: bytes) -> tuple[int, int]:
    """Kiểm tra cấu trúc chunk PNG, CRC32, luồng nén IDAT và trả về (width, height)."""
    if len(data) < 33 or data[8:16] != b"\x00\x00\x00\x0dIHDR":
        raise ValueError("invalid png header")

    width, height = struct.unpack(">II", data[16:24])
    if width <= 0 or height <= 0:
        raise ValueError("invalid png dimensions")

    pos = 8
    idat_parts: list[bytes] = []
    found_iend = False

    while pos < len(data):
        if pos + 12 > len(data):
            raise ValueError("truncated png chunk")
        chunk_len = struct.unpack(">I", data[pos : pos + 4])[0]
        chunk_type = data[pos + 4 : pos + 8]
        data_start = pos + 8
        data_end = data_start + chunk_len
        crc_end = data_end + 4
        if crc_end > len(data):
            raise ValueError("truncated png chunk body")

        expected_crc = struct.unpack(">I", data[data_end:crc_end])[0]
        actual_crc = zlib.crc32(data[pos + 4 : data_end]) & 0xFFFFFFFF
        if actual_crc != expected_crc:
            raise ValueError("bad png crc")

        if chunk_type == b"IDAT":
            idat_parts.append(data[data_start:data_end])
        elif chunk_type == b"IEND":
            found_iend = True
            break
        pos = crc_end

    if not found_iend or not idat_parts:
        raise ValueError("missing png IEND or IDAT")

    if width * height <= _MAX_PNG_DECOMPRESS_PIXELS:
        max_bytes = min(64 * 1024 * 1024, height * (1 + width * 8) + 1024)
        dec = zlib.decompressobj()
        try:
            out = dec.decompress(b"".join(idat_parts), max_bytes)
        except zlib.error as exc:
            raise ValueError("corrupt png zlib") from exc
        if not dec.eof and not dec.unconsumed_tail and len(out) < max_bytes:
            raise ValueError("truncated png zlib")

    return width, height


def _find_jpeg_eoi(data: bytes, start: int) -> bool:
    """Quét dữ liệu nén sau SOS để xác nhận có marker EOI (0xFFD9) thực sự."""
    i = start
    n = len(data)
    while i < n - 1:
        if data[i] != 0xFF:
            i += 1
            continue
        j = i + 1
        while j < n and data[j] == 0xFF:
            j += 1
        if j >= n:
            return False
        marker = data[j]
        if marker == 0xD9:
            return True
        i = j + 1
    return False


def _parse_jpeg_dimensions(data: bytes) -> tuple[int, int]:
    """Kiểm tra marker JPEG từ SOI tới SOS/EOI và trả về (width, height)."""
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        raise ValueError("invalid jpeg soi")

    pos = 2
    n = len(data)
    width = 0
    height = 0
    found_sos = False
    found_eoi = False

    while pos < n:
        if data[pos] != 0xFF:
            raise ValueError("invalid jpeg marker alignment")
        while pos < n and data[pos] == 0xFF:
            pos += 1
        if pos >= n:
            break
        marker = data[pos]
        pos += 1

        if marker == 0x00:
            raise ValueError("unexpected stuffed byte before SOS")
        if marker == 0xD9:
            found_eoi = True
            break
        if marker in _JPEG_NO_LENGTH_MARKERS:
            continue

        if pos + 2 > n:
            raise ValueError("truncated jpeg marker length")
        seg_len = struct.unpack(">H", data[pos : pos + 2])[0]
        if seg_len < 2 or pos + seg_len > n:
            raise ValueError("truncated jpeg segment")

        if marker in _JPEG_SOF_MARKERS:
            if seg_len < 7:
                raise ValueError("invalid jpeg SOF")
            height, width = struct.unpack(">HH", data[pos + 3 : pos + 7])

        if marker == 0xDA:
            found_sos = True
            found_eoi = _find_jpeg_eoi(data, pos + seg_len)
            break

        pos += seg_len

    if width <= 0 or height <= 0 or not found_sos or not found_eoi:
        raise ValueError("incomplete jpeg")

    return width, height


def _parse_webp_dimensions(data: bytes) -> tuple[int, int]:
    """Kiểm tra header RIFF WebP và kích thước VP8/VP8L/VP8X."""
    if len(data) < 20 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError("invalid webp header")

    riff_size = struct.unpack("<I", data[4:8])[0]
    if riff_size < 12 or len(data) < riff_size + 8:
        raise ValueError("truncated webp riff")

    chunk_type = data[12:16]
    chunk_size = struct.unpack("<I", data[16:20])[0]
    if 20 + chunk_size > len(data):
        raise ValueError("truncated webp chunk")

    if chunk_type == b"VP8 ":
        if chunk_size < 10 or (data[20] & 0x01) != 0 or data[23:26] != b"\x9d\x01\x2a":
            raise ValueError("invalid webp vp8")
        width = struct.unpack("<H", data[26:28])[0] & 0x3FFF
        height = struct.unpack("<H", data[28:30])[0] & 0x3FFF
    elif chunk_type == b"VP8L":
        if chunk_size < 5 or data[20] != 0x2F:
            raise ValueError("invalid webp vp8l")
        bits = struct.unpack("<I", data[21:25])[0]
        width = (bits & 0x3FFF) + 1
        height = ((bits >> 14) & 0x3FFF) + 1
    elif chunk_type == b"VP8X":
        if chunk_size < 10:
            raise ValueError("invalid webp vp8x")
        width = int.from_bytes(data[24:27], "little") + 1
        height = int.from_bytes(data[27:30], "little") + 1
    else:
        raise ValueError("unsupported webp chunk")

    if width <= 0 or height <= 0:
        raise ValueError("invalid webp dimensions")
    return width, height


def _validate_image_bytes(data: bytes, ext: str) -> None:
    """Giải mã cấu trúc tối thiểu và chặn ảnh hỏng hoặc quá nhỏ (< 32px)."""
    try:
        if ext == ".png":
            width, height = _parse_png_dimensions(data)
        elif ext == ".jpg":
            width, height = _parse_jpeg_dimensions(data)
        elif ext == ".webp":
            width, height = _parse_webp_dimensions(data)
        else:
            raise ValueError("unknown ext")
    except (ValueError, struct.error) as exc:
        raise AppError(422, "IMAGE_UNREADABLE") from exc

    if width < MIN_IMAGE_DIMENSION or height < MIN_IMAGE_DIMENSION:
        raise AppError(422, "IMAGE_UNREADABLE")


async def read_and_validate_image(upload: UploadFile) -> tuple[bytes, str]:
    """Đọc ảnh tải lên, kiểm tra giới hạn 10 MB, magic bytes, cấu trúc và kích thước tối thiểu."""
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
        raise AppError(422, "IMAGE_UNREADABLE")

    data = b"".join(chunks)
    ext = detect_image_extension(data)
    if ext is None:
        raise AppError(415, "UNSUPPORTED_FILE")

    _validate_image_bytes(data, ext)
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

