"""Nạp cấu hình luật cứng từ rules_config.json và các hàm chuẩn hóa chuỗi tiếng Việt."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

RULES_CONFIG_PATH = Path(__file__).resolve().parent / "rules_config.json"


def load_rules_config(path: Path | None = None) -> dict[str, Any]:
    """Đọc file cấu hình ngưỡng và từ khóa luật cứng."""
    target = path if path is not None else RULES_CONFIG_PATH
    return json.loads(target.read_text(encoding="utf-8"))


def normalize_vietnamese(text: str) -> str:
    """Chuyển chuỗi tiếng Việt về dạng không dấu, chữ thường, gọn khoảng trắng."""
    replaced = text.replace("đ", "d").replace("Đ", "d")
    decomposed = unicodedata.normalize("NFD", replaced)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return " ".join(stripped.lower().split())


def normalize_account(account: str) -> str:
    """Chuẩn hóa số tài khoản bằng cách bỏ khoảng trắng và dấu phân tách."""
    return re.sub(r"[\s._-]+", "", account.strip()).lower()
