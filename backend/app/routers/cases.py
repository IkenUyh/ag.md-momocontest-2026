"""Router quản lý hồ sơ nghi vấn (Checkpoint 1 và các thao tác report, share ở Checkpoint 3)."""

from __future__ import annotations

import json
import logging
import secrets
import time
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Body, Depends, File, Form, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import inspect, text, update
from sqlalchemy.orm import Session

from app import config
from app.db import get_db
from app.deps import read_and_validate_image, require_device_id, validate_text_content
from app.errors import AppError
from app.rate_limit import require_ai_rate_limit, require_write_rate_limit
from app.models import (
    CaseModel,
    EvidenceModel,
    PredictionModel,
    ReportModel,
    ShareModel,
    TransferModel,
    count_evidences_for_cases,
    get_case_for_device,
    list_cases_for_device,
    list_evidences_for_case,
    list_predictions_for_case,
    transfer_accounts_for_cases,
)
from app.schemas import (
    AddEvidenceResponse,
    Analysis,
    Case,
    CaseSummary,
    CreateCaseRequest,
    Evidence,
    ListCasesResponse,
    Prediction,
    ReportRequest,
    ReportResponse,
    ScenarioRef,
    ShareLinkResponse,
    StepRef,
)
from app.services.ai_bridge import run_analyze_evidence_async
from app.services.cases_service import (
    build_case_summary,
    build_timeline,
    compute_max_amount,
    merge_analysis,
    update_predictions_for_evidence,
)
from app.services.entities import record_entities_for_evidence
from app.services.isolation import isolation_alert
from app.services.cleanup import remove_upload_file
from app.services.clusters import invalidate_ops_clusters_cache
from app.services.link_rules import (
    apply_call_forwarding_rules_to_analysis,
    apply_link_checks_to_analysis,
    check_links,
    extract_urls,
)
from app.services.metrics import ai_metrics
from app.services.mock_ai import analyze_evidence_mock
from app.services.report import draft_report_async
from app.time_utils import now_iso, offset_days_iso

logger = logging.getLogger("backend.cases")

router = APIRouter(
    prefix="/api/cases",
    tags=["cases"],
    dependencies=[Depends(require_device_id)],
)

ALLOWED_EVIDENCE_KINDS = {"image", "text", "link", "qr"}


def _loads_optional(raw: str | None) -> Any:
    if not raw:
        return None
    return json.loads(raw)


def _to_case_summary(row: CaseModel, evidence_count: int) -> CaseSummary:
    scenario_data = _loads_optional(row.scenario_json)
    step_data = _loads_optional(row.current_step_json)
    return CaseSummary(
        id=row.id,
        title=row.title,
        channel=row.channel,  # type: ignore[arg-type]
        created_at=row.created_at,
        updated_at=row.updated_at,
        risk_level=row.risk_level,  # type: ignore[arg-type]
        scenario=ScenarioRef.model_validate(scenario_data) if scenario_data else None,
        current_step=StepRef.model_validate(step_data) if step_data else None,
        evidence_count=evidence_count,
        is_demo=row.is_demo,
    )


def _to_evidence_schema(ev: EvidenceModel) -> Evidence:
    return Evidence(
        id=ev.id,
        kind=ev.kind,  # type: ignore[arg-type]
        created_at=ev.created_at,
        preview=ev.preview,
        image_stored=ev.image_stored,
        analysis=Analysis.model_validate(json.loads(ev.analysis_json)),
    )


def _to_prediction_schema(pred: PredictionModel) -> Prediction:
    return Prediction(
        text=pred.text,
        created_at=pred.created_at,
        status=pred.status,  # type: ignore[arg-type]
        confirmed_at=pred.confirmed_at,
        confirmed_by_evidence_id=pred.confirmed_by_evidence_id,
    )


def _to_case_detail(db: Session, row: CaseModel) -> Case:
    scenario_data = _loads_optional(row.scenario_json)
    step_data = _loads_optional(row.current_step_json)
    analysis_data = _loads_optional(row.analysis_json)
    ev_rows = list_evidences_for_case(db, row.id)
    evidences = [_to_evidence_schema(ev) for ev in ev_rows]
    predictions = [_to_prediction_schema(p) for p in list_predictions_for_case(db, row.id)]
    return Case(
        id=row.id,
        title=row.title,
        channel=row.channel,  # type: ignore[arg-type]
        created_at=row.created_at,
        updated_at=row.updated_at,
        risk_level=row.risk_level,  # type: ignore[arg-type]
        scenario=ScenarioRef.model_validate(scenario_data) if scenario_data else None,
        current_step=StepRef.model_validate(step_data) if step_data else None,
        is_demo=row.is_demo,
        evidence=evidences,
        analysis=Analysis.model_validate(analysis_data) if analysis_data else None,
        timeline=build_timeline(ev_rows),
        predictions=predictions,
        isolation=isolation_alert(row),
    )


@router.post(
    "",
    response_model=Case,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_write_rate_limit)],
)
def create_case(
    payload: CreateCaseRequest,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> Case:
    """Tạo hồ sơ nghi vấn mới, chưa có bằng chứng."""
    ts = now_iso()
    row = CaseModel(
        id=f"case-{uuid.uuid4().hex[:12]}",
        device_id=device_id,
        title=payload.title,
        channel=payload.channel,
        created_at=ts,
        updated_at=ts,
        risk_level="safe",
        reported=False,
        is_demo=False,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_case_detail(db, row)


@router.get("", response_model=ListCasesResponse)
def list_cases(
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> ListCasesResponse:
    """Danh sách hồ sơ của thiết bị này cộng các hồ sơ demo."""
    rows = list_cases_for_device(db, device_id)
    counts = count_evidences_for_cases(db, [row.id for row in rows])
    items = [_to_case_summary(row, counts.get(row.id, 0)) for row in rows]
    return ListCasesResponse(items=items)


@router.get("/{case_id}", response_model=Case)
def get_case(
    case_id: str,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> Case:
    """Chi tiết hồ sơ của thiết bị này hoặc hồ sơ demo."""
    row = get_case_for_device(db, case_id, device_id)
    if row is None:
        raise AppError(404, "CASE_NOT_FOUND")
    return _to_case_detail(db, row)


def _delete_optional_case_rows(db: Session, case_id: str) -> None:
    """Xóa các bảng phụ gắn với hồ sơ (predictions, case_entities) nếu đã tồn tại trong CSDL."""
    inspector = inspect(db.get_bind())
    for table_name in ("predictions", "case_entities"):
        if inspector.has_table(table_name):
            db.execute(
                text(f"DELETE FROM {table_name} WHERE case_id = :case_id"),
                {"case_id": case_id},
            )


@router.delete("/{case_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_case(
    case_id: str,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> Response:
    """Xóa vĩnh viễn hồ sơ của thiết bị chủ sở hữu và toàn bộ dữ liệu, ảnh liên quan."""
    row = get_case_for_device(db, case_id, device_id)
    if row is None:
        raise AppError(404, "CASE_NOT_FOUND")
    if row.is_demo:
        raise AppError(422, "VALIDATION_ERROR", "Đây là hồ sơ mẫu nên không xóa được.")

    evidences = list_evidences_for_case(db, row.id)
    image_targets = [
        (ev.file_path, ev.preview)
        for ev in evidences
        if ev.file_path or (ev.preview and ev.preview.startswith("/api/uploads/"))
    ]

    # Giữ lại lịch sử giao dịch, chỉ bỏ liên kết tới hồ sơ sắp xóa
    db.execute(
        update(TransferModel).where(TransferModel.case_id == row.id).values(case_id=None)
    )
    _delete_optional_case_rows(db, row.id)
    db.delete(row)
    db.commit()
    invalidate_ops_clusters_cache()

    for file_path, preview in image_targets:
        remove_upload_file(file_path, preview)

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{case_id}/evidence",
    response_model=AddEvidenceResponse,
    dependencies=[Depends(require_ai_rate_limit)],
)
async def add_evidence(
    case_id: str,
    kind: str = Form(...),
    file: UploadFile | None = File(default=None),
    store_image: str = Form(default="false"),
    content: str | None = Form(default=None),
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> AddEvidenceResponse:
    """Thêm một bằng chứng (image/text/link/qr), phân tích đồng bộ và gộp vào hồ sơ."""
    row = get_case_for_device(db, case_id, device_id)
    if row is None:
        raise AppError(404, "CASE_NOT_FOUND")
    if row.is_demo:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Đây là hồ sơ mẫu nên không thêm bằng chứng được. Bạn tạo hồ sơ mới để thử nhé.",
        )

    kind_clean = kind.strip().lower()
    if kind_clean not in ALLOWED_EVIDENCE_KINDS:
        raise AppError(422, "VALIDATION_ERROR", "Loại bằng chứng chưa đúng. Bạn chọn lại giúp mình nhé.")

    image_bytes: bytes | None = None
    image_ext: str | None = None
    cleaned_content: str | None = None

    if kind_clean == "image":
        if file is None:
            raise AppError(422, "VALIDATION_ERROR", "Vui lòng chọn ảnh để gửi.")
        image_bytes, image_ext = await read_and_validate_image(file)
    else:
        cleaned_content = validate_text_content(content)

    prior_evidences = list_evidences_for_case(db, row.id)
    case_summary = build_case_summary(row, prior_evidences)

    # Phân tích trước, chỉ lưu bằng chứng và ảnh sau khi AI trả về thành công
    if config.settings.use_mock_ai:
        mock_started = time.monotonic()
        raw_analysis = analyze_evidence_mock(
            kind=kind_clean,
            content=cleaned_content,
            image_bytes=image_bytes,
        )
        ai_metrics.record(
            checkpoint="cp1",
            source="mock",
            status="ok",
            duration_ms=(time.monotonic() - mock_started) * 1000.0,
        )
    else:
        raw_analysis = await run_analyze_evidence_async(
            image_bytes=image_bytes,
            text=cleaned_content,
            case_summary=case_summary,
            model=config.settings.llm_model or None,
            fallback_model=config.settings.llm_fallback_model,
        )

    try:
        validated_analysis = Analysis.model_validate(raw_analysis).model_dump()
    except ValidationError as exc:
        logger.warning("AI response failed schema validation (%s)", type(exc).__name__)
        raise AppError(503, "AI_UNAVAILABLE") from exc

    urls = extract_urls(
        cleaned_content,
        kind=kind_clean,
        existing_links=validated_analysis["entities"]["links"],
    )
    if urls:
        hard_checks = await check_links(urls)
        validated_analysis = apply_link_checks_to_analysis(
            validated_analysis,
            hard_checks,
            extracted_urls=urls,
        )
        validated_analysis = Analysis.model_validate(validated_analysis).model_dump()

    validated_analysis = apply_call_forwarding_rules_to_analysis(
        validated_analysis,
        cleaned_content=cleaned_content,
    )
    validated_analysis = Analysis.model_validate(validated_analysis).model_dump()

    image_stored = False
    file_path_rel: str | None = None
    preview: str | None = None
    written_file: Path | None = None

    if kind_clean == "image":
        if store_image.strip().lower() == "true" and image_bytes is not None and image_ext is not None:
            upload_dir = config.settings.upload_path
            upload_dir.mkdir(parents=True, exist_ok=True)
            filename = f"{secrets.token_urlsafe(18)}{image_ext}"
            written_file = upload_dir / filename
            written_file.write_bytes(image_bytes)
            image_stored = True
            file_path_rel = filename
            preview = f"/api/uploads/{filename}"
    else:
        assert cleaned_content is not None
        preview = cleaned_content[:120]

    ts = now_iso()
    ev_row = EvidenceModel(
        id=f"ev-{time.time_ns():019d}-{secrets.token_hex(4)}",
        case_id=row.id,
        kind=kind_clean,
        created_at=ts,
        preview=preview,
        image_stored=image_stored,
        file_path=file_path_rel,
        analysis_json=json.dumps(validated_analysis, ensure_ascii=False),
    )
    db.add(ev_row)
    db.flush()

    update_predictions_for_evidence(
        db,
        case_id=row.id,
        evidence_id=ev_row.id,
        analysis=validated_analysis,
        ts=ts,
    )
    record_entities_for_evidence(
        db,
        case_id=row.id,
        evidence_id=ev_row.id,
        analysis=validated_analysis,
        seen_at=ts,
    )

    prev_analysis = _loads_optional(row.analysis_json)
    merged = merge_analysis(prev_analysis, validated_analysis)

    row.updated_at = ts
    row.risk_level = merged["risk_level"]
    row.scenario_json = (
        json.dumps(merged["scenario"], ensure_ascii=False) if merged.get("scenario") else None
    )
    row.current_step_json = (
        json.dumps(merged["current_step"], ensure_ascii=False)
        if merged.get("current_step")
        else None
    )
    row.analysis_json = json.dumps(merged, ensure_ascii=False)
    row.max_amount = compute_max_amount(merged, row.max_amount)

    try:
        db.commit()
    except Exception:
        db.rollback()
        if written_file is not None:
            written_file.unlink(missing_ok=True)
        raise
    invalidate_ops_clusters_cache()

    db.refresh(ev_row)
    db.refresh(row)

    return AddEvidenceResponse(
        evidence=_to_evidence_schema(ev_row),
        case=_to_case_detail(db, row),
    )


@router.post(
    "/{case_id}/report",
    response_model=ReportResponse,
    dependencies=[Depends(require_ai_rate_limit)],
)
async def create_case_report(
    case_id: str,
    payload: ReportRequest = Body(default_factory=ReportRequest),
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> ReportResponse:
    """Tạo hướng dẫn giờ vàng và đơn tố giác từ hồ sơ."""
    row = get_case_for_device(db, case_id, device_id)
    if row is None:
        raise AppError(404, "CASE_NOT_FOUND")

    evidences = list_evidences_for_case(db, row.id)
    if not evidences and not row.scenario_json:
        raise AppError(422, "CASE_EMPTY")

    report = await draft_report_async(
        row,
        lost_amount=payload.lost_amount,
        transferred_at=payload.transferred_at,
        evidences=evidences,
        extra_accounts=transfer_accounts_for_cases(db, [row.id]).get(row.id, []),
    )

    if not row.is_demo:
        ts = now_iso()
        db.add(
            ReportModel(
                id=f"rep-{uuid.uuid4().hex[:12]}",
                case_id=row.id,
                lost_amount=payload.lost_amount,
                transferred_at=payload.transferred_at,
                report_json=report.model_dump_json(),
                created_at=ts,
            )
        )
        row.reported = True
        if payload.lost_amount is not None:
            row.max_amount = max(row.max_amount or 0, payload.lost_amount)

        db.commit()
        invalidate_ops_clusters_cache()
    return report


@router.post(
    "/{case_id}/share",
    response_model=ShareLinkResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_write_rate_limit)],
)
def create_case_share(
    case_id: str,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> ShareLinkResponse:
    """Tạo link tóm tắt gửi người thân, hết hạn sau 7 ngày."""
    row = get_case_for_device(db, case_id, device_id)
    if row is None:
        raise AppError(404, "CASE_NOT_FOUND")

    token = secrets.token_urlsafe(16)
    created_at = now_iso()
    expires_at = offset_days_iso(7)

    db.add(
        ShareModel(
            token=token,
            case_id=row.id,
            created_at=created_at,
            expires_at=expires_at,
        )
    )
    db.commit()

    base_url = config.settings.frontend_url.strip().rstrip("/")
    share_url = f"{base_url}/share/{token}" if base_url else f"/share/{token}"

    return ShareLinkResponse(
        token=token,
        url=share_url,
        expires_at=expires_at,
    )
