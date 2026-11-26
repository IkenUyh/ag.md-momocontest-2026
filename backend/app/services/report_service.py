"""Tương thích ngược cho module report.py."""

from __future__ import annotations

from app.services.report import draft_report, draft_report_async

__all__ = ["draft_report", "draft_report_async"]
