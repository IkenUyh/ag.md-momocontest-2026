"""Dịch vụ xóa file ảnh bằng chứng trên đĩa và dọn ảnh đã lưu quá hạn."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import config
from app.models import CaseModel, EvidenceModel
from app.time_utils import now_vn, parse_iso_vn

logger = logging.getLogger("backend.cleanup")

UPLOAD_URL_PREFIX = "/api/uploads/"


def _resolve_upload_filename(file_path: str | None, preview: str | None) -> str | None:
    if file_path and file_path.strip():
        candidate = file_path.strip()
    elif preview and preview.startswith(UPLOAD_URL_PREFIX):
        candidate = preview[len(UPLOAD_URL_PREFIX) :].strip()
    else:
        return None

    safe_name = Path(candidate).name
    if not safe_name or safe_name != candidate or safe_name.startswith("."):
        return None
    return safe_name


def remove_upload_file(file_path: str | None, preview: str | None = None) -> bool:
    """Xóa file ảnh trong thư mục upload nếu hợp lệ và đang tồn tại trên đĩa."""
    safe_name = _resolve_upload_filename(file_path, preview)
    if safe_name is None:
        return False

    upload_root = config.settings.upload_path.resolve()
    target = (upload_root / safe_name).resolve()
    if upload_root not in target.parents or not target.is_file():
        return False

    try:
        target.unlink(missing_ok=True)
    except OSError as exc:
        logger.warning("Không xóa được file ảnh %s: %s", safe_name, type(exc).__name__)
        return False
    return True


def cleanup_expired_images(
    db: Session,
    *,
    retention_days: int | None = None,
    now: datetime | None = None,
) -> int:
    """Xóa file ảnh đã lưu quá số ngày giữ (mặc định 30 ngày) và xóa dấu vết trong DB."""
    days = retention_days if retention_days is not None else config.settings.image_retention_days
    reference_now = now if now is not None else now_vn()
    cutoff = reference_now - timedelta(days=days)

    stmt = (
        select(EvidenceModel)
        .join(CaseModel, EvidenceModel.case_id == CaseModel.id)
        .where(
            EvidenceModel.kind == "image",
            EvidenceModel.image_stored.is_(True),
            CaseModel.is_demo.is_(False),
        )
    )
    rows = list(db.scalars(stmt).all())

    expired_files: list[tuple[str | None, str | None]] = []
    for ev in rows:
        try:
            created_at = parse_iso_vn(ev.created_at)
        except ValueError:
            continue
        if created_at <= cutoff:
            expired_files.append((ev.file_path, ev.preview))
            ev.image_stored = False
            ev.preview = None
            ev.file_path = None

    if not expired_files:
        return 0

    db.commit()

    for file_path, preview in expired_files:
        remove_upload_file(file_path, preview)

    logger.info("Đã dọn %d ảnh lưu quá %d ngày.", len(expired_files), days)
    return len(expired_files)
