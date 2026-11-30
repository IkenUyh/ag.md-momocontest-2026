"""Định nghĩa các bảng cơ sở dữ liệu và các hàm truy vấn cơ bản."""

from __future__ import annotations

from sqlalchemy import (
    BigInteger,
    Boolean,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    and_,
    exists,
    func,
    or_,
    select,
    update,
)
from sqlalchemy.orm import Mapped, Session, aliased, mapped_column, relationship

from app.db import Base
from app.time_utils import now_iso


class CaseModel(Base):
    __tablename__ = "cases"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    device_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    channel: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False, default="safe")
    scenario_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    current_step_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    analysis_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    max_amount: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    reported: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)

    evidences: Mapped[list[EvidenceModel]] = relationship(
        back_populates="case",
        cascade="all, delete-orphan",
        order_by=lambda: (EvidenceModel.created_at.asc(), EvidenceModel.id.asc()),
    )
    shares: Mapped[list[ShareModel]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )
    reports: Mapped[list[ReportModel]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )
    predictions: Mapped[list[PredictionModel]] = relationship(
        back_populates="case",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by=lambda: (PredictionModel.created_at.desc(), PredictionModel.id.desc()),
    )
    entities: Mapped[list[CaseEntityModel]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )


class EvidenceModel(Base):
    __tablename__ = "evidences"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
    preview: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_stored: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    file_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    analysis_json: Mapped[str] = mapped_column(Text, nullable=False)

    case: Mapped[CaseModel] = relationship(back_populates="evidences")


class TransferModel(Base):
    __tablename__ = "transfers"
    __table_args__ = (
        Index("ix_transfers_outcome_scheduled_at", "outcome", "scheduled_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    device_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    case_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("cases.id", ondelete="SET NULL"), nullable=True
    )
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    recipient_name: Mapped[str] = mapped_column(String(200), nullable=False)
    recipient_account: Mapped[str] = mapped_column(String(100), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    outcome: Mapped[str | None] = mapped_column(String(16), nullable=True, default=None)
    # Giờ tiền đi khi người dùng chọn chuyển chậm, None nếu không hẹn
    scheduled_at: Mapped[str | None] = mapped_column(String(40), nullable=True, default=None)
    verdict_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

    turns: Mapped[list[TransferTurnModel]] = relationship(
        back_populates="transfer",
        cascade="all, delete-orphan",
        order_by="TransferTurnModel.question_number",
    )


class TransferTurnModel(Base):
    __tablename__ = "transfer_turns"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    transfer_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("transfers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_number: Mapped[int] = mapped_column(Integer, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_answers_json: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

    transfer: Mapped[TransferModel] = relationship(back_populates="turns")


class ShareModel(Base):
    __tablename__ = "shares"

    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
    expires_at: Mapped[str] = mapped_column(String(40), nullable=False)

    case: Mapped[CaseModel] = relationship(back_populates="shares")


class ReportModel(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lost_amount: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    transferred_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    report_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

    case: Mapped[CaseModel] = relationship(back_populates="reports")


class PredictionModel(Base):
    __tablename__ = "predictions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evidence_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("evidences.id", ondelete="CASCADE"), nullable=False
    )
    scenario_id: Mapped[str] = mapped_column(String(64), nullable=False)
    predicted_step_index: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    confirmed_by_evidence_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("evidences.id", ondelete="SET NULL"), nullable=True
    )
    confirmed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)

    case: Mapped[CaseModel] = relationship(back_populates="predictions")


class CaseEntityModel(Base):
    __tablename__ = "case_entities"
    __table_args__ = (
        Index("ix_case_entities_kind_value_norm", "kind", "value_norm"),
        UniqueConstraint("case_id", "kind", "value_norm", name="uq_case_entities_case_kind_value"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evidence_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("evidences.id", ondelete="CASCADE"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    value_norm: Mapped[str] = mapped_column(String(255), nullable=False)
    first_seen_at: Mapped[str] = mapped_column(String(40), nullable=False)

    case: Mapped[CaseModel] = relationship(back_populates="entities")


class ClusterReviewModel(Base):
    __tablename__ = "cluster_reviews"

    cluster_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="unreviewed")
    updated_at: Mapped[str] = mapped_column(String(40), nullable=False)


# ---------- Hàm truy vấn cơ bản ----------


def not_test_traffic():
    """Điều kiện lọc bỏ hồ sơ của lượt thử dùng dữ liệu mẫu, cho các trang và số đếm công khai.

    Hồ sơ không phải mẫu mà chứa số tài khoản, số điện thoại hoặc tên miền của một hồ sơ mẫu là do
    người thử tạo (chuyển tiền cho người nhận mẫu, gửi ảnh chat mẫu): các số đó là số giả nên người
    dùng thật không thể có. Hồ sơ vẫn nằm trong danh sách của chính thiết bị đó, chỉ không hiện ở
    trang vận hành, cụm đường dây, tra cứu và "Có trong N hồ sơ nghi vấn". Hồ sơ mẫu giữ nguyên.
    """
    own = aliased(CaseEntityModel)
    demo_ent = aliased(CaseEntityModel)
    demo_case = aliased(CaseModel)
    touches_demo = exists().where(
        own.case_id == CaseModel.id,
        exists().where(
            demo_ent.kind == own.kind,
            demo_ent.value_norm == own.value_norm,
            demo_ent.case_id == demo_case.id,
            demo_case.is_demo.is_(True),
        ),
    )
    return or_(CaseModel.is_demo.is_(True), ~touches_demo)


def list_cases_for_device(db: Session, device_id: str) -> list[CaseModel]:
    """Lấy danh sách hồ sơ của thiết bị cộng hồ sơ demo, mới cập nhật đứng trước.

    Hồ sơ mẫu của trang vận hành (is_demo nhưng device_id khác "demo") không hiện ở đây.
    """
    stmt = (
        select(CaseModel)
        .where(
            or_(
                CaseModel.device_id == device_id,
                and_(CaseModel.is_demo.is_(True), CaseModel.device_id == "demo"),
            )
        )
        .order_by(CaseModel.updated_at.desc())
    )
    return list(db.scalars(stmt).all())


def get_case_for_device(db: Session, case_id: str, device_id: str) -> CaseModel | None:
    """Lấy hồ sơ theo id nếu thuộc thiết bị này hoặc là hồ sơ demo."""
    stmt = select(CaseModel).where(
        CaseModel.id == case_id,
        or_(CaseModel.device_id == device_id, CaseModel.is_demo.is_(True)),
    )
    return db.scalar(stmt)


def count_evidences_for_cases(db: Session, case_ids: list[str]) -> dict[str, int]:
    """Đếm số bằng chứng theo từng case_id."""
    if not case_ids:
        return {}
    stmt = (
        select(EvidenceModel.case_id, func.count(EvidenceModel.id))
        .where(EvidenceModel.case_id.in_(case_ids))
        .group_by(EvidenceModel.case_id)
    )
    return {case_id: int(count) for case_id, count in db.execute(stmt).all()}


def transfer_accounts_for_cases(db: Session, case_ids: list[str]) -> dict[str, list[str]]:
    """Số tài khoản người nhận của các giao dịch gắn với từng hồ sơ, cũ trước mới sau."""
    if not case_ids:
        return {}
    stmt = (
        select(TransferModel.case_id, TransferModel.recipient_account)
        .where(TransferModel.case_id.in_(case_ids))
        .order_by(TransferModel.created_at)
    )
    result: dict[str, list[str]] = {}
    for case_id, account in db.execute(stmt).all():
        if case_id and account and account.strip():
            result.setdefault(case_id, []).append(account.strip())
    return result


def list_evidences_for_case(db: Session, case_id: str) -> list[EvidenceModel]:
    stmt = (
        select(EvidenceModel)
        .where(EvidenceModel.case_id == case_id)
        .order_by(EvidenceModel.created_at.asc(), EvidenceModel.id.asc())
    )
    return list(db.scalars(stmt).all())


def get_transfer_for_device(db: Session, transfer_id: str, device_id: str) -> TransferModel | None:
    stmt = select(TransferModel).where(
        TransferModel.id == transfer_id,
        TransferModel.device_id == device_id,
    )
    return db.scalar(stmt)


def list_transfers_for_device(
    db: Session,
    device_id: str,
    *,
    limit: int = 20,
    cursor: tuple[str, str] | None = None,
) -> list[TransferModel]:
    """Lấy danh sách giao dịch của thiết bị, mới nhất đứng trước, phân trang theo con trỏ."""
    stmt = select(TransferModel).where(TransferModel.device_id == device_id)
    if cursor is not None:
        cursor_created_at, cursor_id = cursor
        stmt = stmt.where(
            or_(
                TransferModel.created_at < cursor_created_at,
                and_(
                    TransferModel.created_at == cursor_created_at,
                    TransferModel.id < cursor_id,
                ),
            )
        )
    stmt = stmt.order_by(TransferModel.created_at.desc(), TransferModel.id.desc()).limit(limit + 1)
    return list(db.scalars(stmt).all())


def settle_due_transfers(db: Session, *, now_ts: str | None = None) -> int:
    """Chốt nguyên tử các giao dịch chuyển chậm đã đến hoặc quá giờ hẹn sang trạng thái sent."""
    cutoff = now_ts if now_ts is not None else now_iso()
    stmt = (
        update(TransferModel)
        .where(
            TransferModel.outcome == "scheduled",
            TransferModel.scheduled_at.is_not(None),
            TransferModel.scheduled_at <= cutoff,
        )
        .values(outcome="sent")
        .execution_options(synchronize_session=False)
    )
    result = db.execute(stmt)
    updated = int(result.rowcount or 0)
    if updated > 0:
        db.commit()
        db.expire_all()
    else:
        db.rollback()
    return updated


def list_turns_for_transfer(db: Session, transfer_id: str) -> list[TransferTurnModel]:
    stmt = (
        select(TransferTurnModel)
        .where(TransferTurnModel.transfer_id == transfer_id)
        .order_by(TransferTurnModel.question_number.asc())
    )
    return list(db.scalars(stmt).all())


def get_share_by_token(db: Session, token: str) -> ShareModel | None:
    stmt = select(ShareModel).where(ShareModel.token == token)
    return db.scalar(stmt)


def list_ops_cases(
    db: Session,
    *,
    limit: int | None = None,
    cursor: tuple[str, str] | None = None,
) -> list[CaseModel]:
    """Lấy các hồ sơ có mức rủi ro check hoặc danger cho đội vận hành, mới cập nhật đứng trước."""
    stmt = select(CaseModel).where(
        CaseModel.risk_level.in_(["check", "danger"]),
        not_test_traffic(),
    )
    if cursor is not None:
        cursor_updated_at, cursor_id = cursor
        stmt = stmt.where(
            or_(
                CaseModel.updated_at < cursor_updated_at,
                and_(
                    CaseModel.updated_at == cursor_updated_at,
                    CaseModel.id < cursor_id,
                ),
            )
        )
    stmt = stmt.order_by(CaseModel.updated_at.desc(), CaseModel.id.desc())
    if limit is not None:
        stmt = stmt.limit(limit + 1)
    return list(db.scalars(stmt).all())


def get_cluster_reviews(db: Session, cluster_ids: list[str]) -> dict[str, str]:
    """Lấy trạng thái rà soát của chuyên viên theo từng cluster_id."""
    if not cluster_ids:
        return {}
    stmt = select(ClusterReviewModel.cluster_id, ClusterReviewModel.status).where(
        ClusterReviewModel.cluster_id.in_(cluster_ids)
    )
    return {cluster_id: status for cluster_id, status in db.execute(stmt).all()}


def upsert_cluster_review(
    db: Session,
    *,
    cluster_id: str,
    status: str,
    updated_at: str,
) -> ClusterReviewModel:
    """Tạo mới hoặc cập nhật trạng thái xác minh cụm của chuyên viên."""
    row = db.get(ClusterReviewModel, cluster_id)
    if row is None:
        row = ClusterReviewModel(
            cluster_id=cluster_id,
            status=status,
            updated_at=updated_at,
        )
        db.add(row)
    else:
        row.status = status
        row.updated_at = updated_at
    db.flush()
    return row


def list_predictions_for_case(db: Session, case_id: str) -> list[PredictionModel]:
    """Lấy danh sách dự đoán của một hồ sơ, mới nhất đứng trước."""
    stmt = (
        select(PredictionModel)
        .where(PredictionModel.case_id == case_id)
        .order_by(PredictionModel.created_at.desc(), PredictionModel.id.desc())
    )
    return list(db.scalars(stmt).all())


def list_pending_predictions_for_case(db: Session, case_id: str) -> list[PredictionModel]:
    """Lấy các dự đoán đang chờ xác nhận của một hồ sơ, mới nhất đứng trước."""
    stmt = (
        select(PredictionModel)
        .where(
            PredictionModel.case_id == case_id,
            PredictionModel.status == "pending",
        )
        .order_by(PredictionModel.created_at.desc(), PredictionModel.id.desc())
    )
    return list(db.scalars(stmt).all())


def get_latest_prediction_for_case(db: Session, case_id: str) -> PredictionModel | None:
    """Lấy dự đoán mới nhất của một hồ sơ."""
    stmt = (
        select(PredictionModel)
        .where(PredictionModel.case_id == case_id)
        .order_by(PredictionModel.created_at.desc(), PredictionModel.id.desc())
        .limit(1)
    )
    return db.scalar(stmt)


def list_own_cases_for_device(db: Session, device_id: str) -> list[CaseModel]:
    """Lấy các hồ sơ thuộc thiết bị (không gồm hồ sơ demo), mới cập nhật đứng trước."""
    stmt = (
        select(CaseModel)
        .where(CaseModel.device_id == device_id, CaseModel.is_demo.is_(False))
        .order_by(CaseModel.updated_at.desc())
    )
    return list(db.scalars(stmt).all())


def count_real_cases(db: Session) -> int:
    """Đếm số hồ sơ thật (loại hồ sơ demo và hồ sơ thử dùng thực thể mẫu)."""
    stmt = select(func.count(CaseModel.id)).where(
        CaseModel.is_demo.is_(False),
        not_test_traffic(),
    )
    return int(db.scalar(stmt) or 0)


def count_cancelled_delayed_transfers(db: Session) -> int:
    """Đếm số giao dịch chuyển chậm (có scheduled_at) đã được người dùng bấm hủy kịp."""
    stmt = select(func.count(TransferModel.id)).where(
        TransferModel.outcome == "cancelled",
        TransferModel.scheduled_at.is_not(None),
    )
    return int(db.scalar(stmt) or 0)

