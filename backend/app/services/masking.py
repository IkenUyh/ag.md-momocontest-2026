"""Tiện ích che dữ liệu nhạy cảm và khử trùng lặp cho đội vận hành."""

from __future__ import annotations

import re
from urllib.parse import urlparse


def dedupe_preserve_order(items: list[str]) -> list[str]:
    """Khử trùng lặp danh sách chuỗi nhưng giữ nguyên thứ tự xuất hiện."""
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        if item and item not in seen:
            seen.add(item)
            result.append(item)
    return result


def mask_account(value: str) -> str:
    """Che số tài khoản, chỉ giữ 4 chữ số cuối theo dạng ******1234."""
    digits = re.sub(r"\D", "", value)
    if len(digits) < 4:
        return "******"
    return f"******{digits[-4:]}"


def mask_phone(value: str) -> str:
    """Che số điện thoại, giữ 4 số đầu và 3 số cuối theo dạng 0900 *** 001."""
    digits = re.sub(r"\D", "", value)
    if len(digits) == 11 and digits.startswith("84"):
        digits = "0" + digits[2:]
    if len(digits) < 7:
        return "***"
    return f"{digits[:4]} *** {digits[-3:]}"


def extract_domain(url: str) -> str:
    """Trích tên miền chữ thường từ URL, bỏ đường dẫn và tham số."""
    raw = url.strip()
    if not raw:
        return ""
    candidate = raw if "://" in raw else f"http://{raw}"
    parsed = urlparse(candidate)
    host = (parsed.hostname or "").lower()
    if host:
        return host
    return raw.split("/", 1)[0].lower()

