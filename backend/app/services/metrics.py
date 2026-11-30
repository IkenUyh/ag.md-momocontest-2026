"""Bộ đếm số liệu vận hành nhẹ trong bộ nhớ cho các lượt gọi AI (không lưu dữ liệu cá nhân)."""

from __future__ import annotations

import math
import threading
from collections import deque
from typing import Any, Literal

from app.time_utils import now_iso

CheckpointName = Literal["cp1", "cp2", "cp3"]
MetricSource = Literal["primary", "fallback", "mock"]
MetricStatus = Literal["ok", "timeout", "error"]

CHECKPOINTS: tuple[CheckpointName, ...] = ("cp1", "cp2", "cp3")
LATENCY_BUFFER_SIZE = 200


def _empty_checkpoint_counts() -> dict[str, int]:
    return {
        "total_calls": 0,
        "ok_calls": 0,
        "timeout_calls": 0,
        "error_calls": 0,
        "fallback_calls": 0,
        "mock_calls": 0,
    }


def _percentile(sorted_values: list[float], p: float) -> float | None:
    """Tính phân vị thứ p (0..100) trên mảng đã sắp xếp bằng nội suy tuyến tính R-7."""
    n = len(sorted_values)
    if n == 0:
        return None
    if n == 1:
        return sorted_values[0]
    rank = (p / 100.0) * (n - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return sorted_values[low]
    fraction = rank - low
    return sorted_values[low] + (sorted_values[high] - sorted_values[low]) * fraction


class AIMetricsCollector:
    """Bộ đếm số liệu vận hành AI an toàn đa luồng với ring buffer 200 mẫu độ trễ gần nhất."""

    def __init__(self, max_latency_samples: int = LATENCY_BUFFER_SIZE) -> None:
        if max_latency_samples <= 0:
            raise ValueError("max_latency_samples must be positive")
        self._lock = threading.Lock()
        self._max_latency_samples = max_latency_samples
        self._started_at: str = now_iso()
        self._latencies_ms: deque[float] = deque(maxlen=max_latency_samples)
        self._total_calls = 0
        self._ok_calls = 0
        self._timeout_calls = 0
        self._error_calls = 0
        self._fallback_calls = 0
        self._mock_calls = 0
        self._primary_calls = 0
        self._by_checkpoint: dict[CheckpointName, dict[str, int]] = {
            cp: _empty_checkpoint_counts() for cp in CHECKPOINTS
        }

    def record(
        self,
        *,
        checkpoint: CheckpointName,
        source: MetricSource,
        status: MetricStatus,
        duration_ms: float,
    ) -> None:
        """Ghi nhận một lượt gọi AI bằng số liệu tổng hợp, không lưu nội dung hay PII."""
        if checkpoint not in self._by_checkpoint:
            raise ValueError(f"Unsupported checkpoint: {checkpoint}")
        if source not in ("primary", "fallback", "mock"):
            raise ValueError(f"Unsupported source: {source}")
        if status not in ("ok", "timeout", "error"):
            raise ValueError(f"Unsupported status: {status}")

        ms = 0.0 if not math.isfinite(duration_ms) else max(0.0, float(duration_ms))

        with self._lock:
            self._total_calls += 1
            if status == "ok":
                self._ok_calls += 1
            elif status == "timeout":
                self._timeout_calls += 1
            else:
                self._error_calls += 1

            if source == "fallback":
                self._fallback_calls += 1
            elif source == "mock":
                self._mock_calls += 1
            else:
                self._primary_calls += 1

            cp_counts = self._by_checkpoint[checkpoint]
            cp_counts["total_calls"] += 1
            if status == "ok":
                cp_counts["ok_calls"] += 1
            elif status == "timeout":
                cp_counts["timeout_calls"] += 1
            else:
                cp_counts["error_calls"] += 1
            if source == "fallback":
                cp_counts["fallback_calls"] += 1
            elif source == "mock":
                cp_counts["mock_calls"] += 1

            self._latencies_ms.append(ms)

    def snapshot(self) -> dict[str, Any]:
        """Trả bản chụp nhất quán các chỉ số vận hành AI và phân vị độ trễ theo giây."""
        with self._lock:
            total = self._total_calls
            error_or_timeout = self._timeout_calls + self._error_calls
            fallback = self._fallback_calls
            started_at = self._started_at
            sorted_ms = sorted(self._latencies_ms)
            by_cp = {cp: dict(counts) for cp, counts in self._by_checkpoint.items()}

        p50_ms = _percentile(sorted_ms, 50.0)
        p95_ms = _percentile(sorted_ms, 95.0)
        return {
            "started_at": started_at,
            "total_ai_calls": total,
            "error_or_timeout_rate": round(error_or_timeout / total, 4) if total > 0 else 0.0,
            "fallback_rate": round(fallback / total, 4) if total > 0 else 0.0,
            "latency_p50_seconds": round(p50_ms / 1000.0, 3) if p50_ms is not None else None,
            "latency_p95_seconds": round(p95_ms / 1000.0, 3) if p95_ms is not None else None,
            "latency_sample_count": len(sorted_ms),
            "by_checkpoint": by_cp,
        }

    def reset(self) -> None:
        """Đưa toàn bộ bộ đếm và ring buffer về trạng thái khởi động mới."""
        with self._lock:
            self._started_at = now_iso()
            self._latencies_ms.clear()
            self._total_calls = 0
            self._ok_calls = 0
            self._timeout_calls = 0
            self._error_calls = 0
            self._fallback_calls = 0
            self._mock_calls = 0
            self._primary_calls = 0
            for cp in CHECKPOINTS:
                self._by_checkpoint[cp] = _empty_checkpoint_counts()


ai_metrics = AIMetricsCollector()

