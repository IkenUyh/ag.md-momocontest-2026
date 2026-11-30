"""Fixture dùng chung cho toàn bộ bộ test backend."""

from __future__ import annotations

import pytest

from app.rate_limit import ai_rate_limiter, lookup_rate_limiter, write_rate_limiter
from app.services.clusters import invalidate_ops_clusters_cache
from app.services.metrics import ai_metrics


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    ai_rate_limiter.reset()
    lookup_rate_limiter.reset()
    write_rate_limiter.reset()
    invalidate_ops_clusters_cache()
    ai_metrics.reset()
    yield
    ai_rate_limiter.reset()
    lookup_rate_limiter.reset()
    write_rate_limiter.reset()
    invalidate_ops_clusters_cache()
    ai_metrics.reset()

