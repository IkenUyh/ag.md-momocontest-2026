"""Tạo bytes ảnh PNG, JPEG, WebP, HEIC hợp lệ hoặc tối thiểu bằng stdlib cho test backend."""

from __future__ import annotations

import struct
import zlib


def make_png(width: int = 64, height: int = 64, rgb: tuple[int, int, int] = (255, 255, 255)) -> bytes:
    """Tạo ảnh PNG hợp lệ kích thước width x height với đầy đủ chunk IHDR, IDAT và IEND."""

    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    pixel = bytes(rgb)
    row = b"\x00" + pixel * width
    raw = row * height
    idat = zlib.compress(raw)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def make_jpeg(width: int = 64, height: int = 64) -> bytes:
    """Tạo cấu trúc JPEG tối thiểu hợp lệ từ SOI, APP0, SOF0, SOS tới EOI."""
    soi = b"\xff\xd8"
    app0_body = b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    app0 = b"\xff\xe0" + struct.pack(">H", len(app0_body) + 2) + app0_body
    dqt_body = b"\x00" + b"\x10" * 64
    dqt = b"\xff\xdb" + struct.pack(">H", len(dqt_body) + 2) + dqt_body
    sof0_body = struct.pack(">BHHB", 8, height, width, 1) + b"\x01\x11\x00"
    sof0 = b"\xff\xc0" + struct.pack(">H", len(sof0_body) + 2) + sof0_body
    sos_body = b"\x01\x01\x00\x00\x3f\x00"
    sos = b"\xff\xda" + struct.pack(">H", len(sos_body) + 2) + sos_body
    scan_data = b"\x00\x7f\xff\x00\x11"
    eoi = b"\xff\xd9"
    return soi + app0 + dqt + sof0 + sos + scan_data + eoi


def make_webp(width: int = 64, height: int = 64) -> bytes:
    """Tạo ảnh WebP VP8L lossless tối thiểu hợp lệ kích thước width x height."""
    bits = ((width - 1) & 0x3FFF) | (((height - 1) & 0x3FFF) << 14)
    payload = b"\x2f" + struct.pack("<I", bits) + b"\x00\x00\x00"
    chunk_size = len(payload)
    padded_payload = payload + (b"\x00" if chunk_size % 2 else b"")
    vp8l = b"VP8L" + struct.pack("<I", chunk_size) + padded_payload
    riff_size = 4 + len(vp8l)
    return b"RIFF" + struct.pack("<I", riff_size) + b"WEBP" + vp8l


def make_heic() -> bytes:
    """Tạo header ISO BMFF giả lập ảnh HEIC của iPhone."""
    return b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic"
