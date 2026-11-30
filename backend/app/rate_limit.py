"""Giới hạn tần suất gọi API theo địa chỉ IP dùng cửa sổ trượt trong bộ nhớ."""

from __future__ import annotations

import math
import threading
import time
from collections import deque

from fastapi import Request

from app import config
from app.errors import AppError


class SlidingWindowRateLimiter:
    """Bộ đếm cửa sổ trượt an toàn đa luồng theo khóa IP."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check_and_record(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: float,
        now: float | None = None,
    ) -> tuple[bool, int]:
        if limit <= 0 or window_seconds <= 0:
            return True, 0

        current = time.monotonic() if now is None else now
        cutoff = current - window_seconds

        with self._lock:
            # Dọn bớt các bucket đã hết hạn khi số lượng IP tăng cao
            if len(self._buckets) > 1000:
                stale_keys = [
                    k for k, q in self._buckets.items() if not q or q[-1] <= cutoff
                ]
                for stale in stale_keys:
                    del self._buckets[stale]

            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, math.ceil(window_seconds - (current - bucket[0])))
                return False, retry_after

            bucket.append(current)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


ai_rate_limiter = SlidingWindowRateLimiter()
lookup_rate_limiter = SlidingWindowRateLimiter()
write_rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    """Lấy địa chỉ IP nguồn, ưu tiên phần tử cuối của X-Forwarded-For để tránh client tự giả mạo đầu header.

    Trên AWS, CloudFront nối IP người dùng vào cuối X-Forwarded-For và nginx (deploy/nginx.conf)
    chuyển nguyên header đó sang backend, nên phần tử cuối là IP người dùng.
    """
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        parts = [part.strip() for part in forwarded.split(",") if part.strip()]
        if parts:
            return parts[-1]

    real_ip = request.headers.get("x-real-ip")
    if real_ip and real_ip.strip():
        return real_ip.strip()

    if request.client and request.client.host:
        return request.client.host

    return "unknown"


def _enforce_rate_limit(
    request: Request,
    limiter: SlidingWindowRateLimiter,
    limit: int,
) -> None:
    """Kiểm tra giới hạn tần suất theo IP trên cửa sổ trượt dùng chung cho các dependency."""
    window_seconds = config.settings.rate_limit_window_seconds
    if limit <= 0 or window_seconds <= 0:
        return

    client_ip = get_client_ip(request)
    allowed, _retry_after = limiter.check_and_record(
        client_ip,
        limit=limit,
        window_seconds=float(window_seconds),
    )
    if not allowed:
        raise AppError(429, "RATE_LIMITED")


def require_ai_rate_limit(request: Request) -> None:
    """Dependency kiểm tra giới hạn tần suất cho các endpoint có gọi AI."""
    _enforce_rate_limit(request, ai_rate_limiter, config.settings.rate_limit_ai_per_minute)


def require_lookup_rate_limit(request: Request) -> None:
    """Dependency kiểm tra giới hạn tần suất cho endpoint tra cứu công khai."""
    _enforce_rate_limit(request, lookup_rate_limiter, config.settings.rate_limit_lookup_per_minute)


def require_write_rate_limit(request: Request) -> None:
    """Dependency kiểm tra giới hạn tần suất cho các endpoint ghi cơ sở dữ liệu không gọi AI."""
    _enforce_rate_limit(request, write_rate_limiter, config.settings.rate_limit_write_per_minute)

