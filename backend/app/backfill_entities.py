"""Script chạy một lần để nạp lại bảng case_entities từ dữ liệu bằng chứng và giao dịch đã có."""

from __future__ import annotations

import json
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal, init_db
from app.models import EvidenceModel, TransferModel
from app.services.entities import record_account_for_case, record_entities_for_evidence

logger = logging.getLogger("backend.backfill")


def backfill_case_entities(db: Session) -> dict[str, int]:
    """Nạp thực thể vào case_entities từ analysis_json của bằng chứng và recipient_account của giao dịch."""
    evidences_scanned = 0
    transfers_scanned = 0
    entities_inserted = 0

    ev_stmt = select(EvidenceModel).order_by(EvidenceModel.created_at.asc(), EvidenceModel.id.asc())
    for ev in db.scalars(ev_stmt).all():
        evidences_scanned += 1
        try:
            analysis = json.loads(ev.analysis_json)
        except ValueError:
            logger.warning("Bỏ qua analysis_json lỗi ở bằng chứng %s", ev.id)
            continue
        if isinstance(analysis, dict):
            entities_inserted += record_entities_for_evidence(
                db,
                case_id=ev.case_id,
                evidence_id=ev.id,
                analysis=analysis,
                seen_at=ev.created_at,
            )

    tr_stmt = (
        select(TransferModel)
        .where(TransferModel.case_id.is_not(None))
        .order_by(TransferModel.created_at.asc(), TransferModel.id.asc())
    )
    for tr in db.scalars(tr_stmt).all():
        transfers_scanned += 1
        if tr.case_id and tr.recipient_account:
            if record_account_for_case(
                db,
                case_id=tr.case_id,
                recipient_account=tr.recipient_account,
                seen_at=tr.created_at,
                evidence_id=None,
            ):
                entities_inserted += 1

    db.commit()
    return {
        "evidences_scanned": evidences_scanned,
        "transfers_scanned": transfers_scanned,
        "entities_inserted": entities_inserted,
    }


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    init_db()
    with SessionLocal() as db:
        stats = backfill_case_entities(db)
    logger.info(
        "Đã nạp xong case_entities: quét %d bằng chứng, %d giao dịch gắn hồ sơ, thêm mới %d thực thể.",
        stats["evidences_scanned"],
        stats["transfers_scanned"],
        stats["entities_inserted"],
    )


if __name__ == "__main__":
    main()
