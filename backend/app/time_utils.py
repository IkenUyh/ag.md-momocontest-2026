"""Tiện ích thời gian dùng chung theo chuẩn ISO 8601 có múi giờ +07:00."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

VN_TZ = timezone(timedelta(hours=7))


def now_vn() -> datetime:
    """Trả về datetime hiện tại ở múi giờ +07:00 (độ chính xác đến giây)."""
    return datetime.now(VN_TZ).replace(microsecond=0)


def format_iso_vn(dt: datetime) -> str:
    """Định dạng datetime thành chuỗi ISO 8601 có múi giờ +07:00."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=VN_TZ)
    else:
        dt = dt.astimezone(VN_TZ)
    return dt.replace(microsecond=0).isoformat()


def now_iso() -> str:
    """Trả về thời điểm hiện tại dạng chuỗi ISO 8601 có múi giờ +07:00."""
    return format_iso_vn(now_vn())


def offset_days_iso(days: int, base: datetime | None = None) -> str:
    """Trả về chuỗi ISO 8601 sau một số ngày tính từ base (mặc định hiện tại)."""
    start = base if base is not None else now_vn()
    return format_iso_vn(start + timedelta(days=days))


def parse_iso_vn(value: str) -> datetime:
    """Chuyển chuỗi ISO 8601 thành datetime có múi giờ +07:00."""
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=VN_TZ)
    return dt.astimezone(VN_TZ)

