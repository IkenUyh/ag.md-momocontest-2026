"""Nghiệp vụ nhận diện loại thực thể tra cứu, chuẩn hóa, che bớt và tổng hợp kết quả."""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlparse

from app.errors import AppError
from app.schemas import LookupKind
from app.services.entities import (
    normalize_account_entity,
    normalize_domain_entity,
    normalize_phone_entity,
)
from app.services.masking import mask_account, mask_phone

_DOMAIN_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", re.IGNORECASE)
_TLD_RE = re.compile(r"^(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})$", re.IGNORECASE)
_PHONE_CHARS_RE = re.compile(r"^[+\d\s().-]+$")
_ACCOUNT_CHARS_RE = re.compile(r"^[0-9a-zA-Z\s-]+$")


def _is_ip_literal(host: str) -> bool:
    clean = host.strip("[]")
    if not clean:
        return False
    try:
        ipaddress.ip_address(clean)
        return True
    except ValueError:
        return False


def _is_valid_domain_host(host: str) -> bool:
    if not host or "." not in host or len(host) > 253:
        return False
    labels = host.split(".")
    if len(labels) < 2:
        return False
    if not all(_DOMAIN_LABEL_RE.match(label) for label in labels):
        return False
    return bool(_TLD_RE.match(labels[-1]))


def _parse_link_candidate(raw: str) -> tuple[str, str] | None:
    """Trả về (value_norm, url_for_check) nếu chuỗi là URL http(s) hoặc tên miền/IP hợp lệ."""
    if not raw or any(ch.isspace() for ch in raw):
        return None

    has_scheme = "://" in raw
    if has_scheme:
        scheme = raw.split("://", 1)[0].lower()
        if scheme not in {"http", "https"}:
            return None
        candidate = raw
    else:
        if "." not in raw or raw.startswith(".") or raw.endswith("."):
            return None
        candidate = f"https://{raw}"

    try:
        parsed = urlparse(candidate)
    except ValueError:
        return None

    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        return None

    if _is_ip_literal(host):
        return host, candidate

    if not _is_valid_domain_host(host):
        return None

    norm_domain = normalize_domain_entity(candidate)
    if not norm_domain:
        return None
    return norm_domain, candidate


def detect_lookup_entity(raw_query: str) -> tuple[LookupKind, str, str, str | None]:
    """Tự nhận diện loại chuỗi tra cứu: trả (lookup_kind, entity_kind, value_norm, url_for_check)."""
    raw = raw_query.strip()
    if not raw or len(raw) > 500:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Vui lòng nhập số điện thoại, số tài khoản hoặc đường link cần tra cứu.",
        )

    # 1. Link hoặc tên miền (ưu tiên kiểm tra trước; SĐT viết có dấu chấm sẽ bị loại vì TLD toàn số)
    if "://" in raw or ("." in raw and not any(ch.isspace() for ch in raw)):
        parsed_link = _parse_link_candidate(raw)
        if parsed_link is not None:
            value_norm, url_for_check = parsed_link
            return "link", "domain", value_norm, url_for_check
        if "://" in raw:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "Đường link chưa đúng định dạng http hoặc https. Bạn kiểm tra lại rồi thử nhé.",
            )

    # 2. Số điện thoại Việt Nam (bỏ qua chuỗi bắt đầu bằng 00 như số tài khoản 0000...)
    if _PHONE_CHARS_RE.match(raw):
        norm_phone = normalize_phone_entity(raw)
        if norm_phone and not norm_phone.startswith("00"):
            return "phone", "phone", norm_phone, None

    # 3. Số tài khoản ngân hàng hoặc ví
    if _ACCOUNT_CHARS_RE.match(raw):
        compact = re.sub(r"[\s-]+", "", raw)
        digit_count = sum(1 for ch in compact if ch.isdigit())
        if 6 <= len(compact) <= 25 and digit_count >= 6:
            norm_account = normalize_account_entity(raw)
            if norm_account:
                return "account", "account", norm_account, None

    raise AppError(
        422,
        "VALIDATION_ERROR",
        "Không nhận ra số điện thoại, số tài khoản hay đường link hợp lệ. Bạn kiểm tra lại rồi thử nhé.",
    )


def mask_lookup_value(kind: LookupKind, value_norm: str) -> str:
    """Che bớt giá trị trước khi trả về cho client công khai."""
    if kind == "phone":
        return mask_phone(value_norm)
    if kind == "account":
        return mask_account(value_norm)
    return value_norm
