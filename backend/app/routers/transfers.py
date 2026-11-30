"""Router kiểm tra giao dịch chuyển tiền (Checkpoint 2)."""

from __future__ import annotations

import base64
import json
import logging
import time
import uuid
from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from app import config
from app.db import get_db
from app.deps import require_device_id
from app.errors import AppError
from app.rate_limit import require_ai_rate_limit
from app.models import (
    CaseModel,
    TransferModel,
    TransferTurnModel,
    get_case_for_device,
    get_latest_prediction_for_case,
    get_transfer_for_device,
    list_evidences_for_case,
    list_transfers_for_device,
    list_turns_for_transfer,
)
from app.schemas import (
    IsolationAlert,
    ListTransfersResponse,
    ScenarioCount,
    ScenarioRef,
    TransferAnswerRequest,
    TransferCheckRequest,
    TransferHistoryItem,
    TransferOutcomeRequest,
    TransferPassResponse,
    TransferQuestionResponse,
    TransferStepResponse,
    TransferVerdict,
    TransferVerdictResponse,
)
from app.services.cases_service import build_case_summary, find_case_by_account_for_device
from app.services.clusters import (
    invalidate_ops_clusters_cache,
    summarize_other_cases_for_account,
)
from app.services.isolation import isolation_alert
from app.services.entities import (
    count_other_risky_cases_for_account,
    record_account_for_case,
)
from app.services.masking import mask_account
from app.services.metrics import ai_metrics
from app.services.mock_ai import transfer_check_mock
from app.services.transfer_ai import (
    build_fallback_verdict,
    build_first_question,
    coerce_verdict_after_max_questions,
    load_scenario_verification_questions,
    run_transfer_check_async,
)
from app.services.transfer_rules import evaluate_transfer_rules
from app.time_utils import format_iso_vn, now_iso, now_vn, parse_iso_vn

logger = logging.getLogger("backend.transfers")

router = APIRouter(
    prefix="/api/transfers",
    tags=["transfers"],
    dependencies=[Depends(require_device_id)],
)


def _load_case_context(
    db: Session,
    linked_case: CaseModel | None,
) -> tuple[str | None, bool]:
    if linked_case is None:
        return None, False
    evidences = list_evidences_for_case(db, linked_case.id)
    summary = build_case_summary(linked_case, evidences)
    return summary, len(evidences) > 0


def _auto_open_case_for_transfer(
    db: Session,
    *,
    device_id: str,
    transfer: TransferModel,
    verdict_data: dict[str, Any],
    linked_case: CaseModel | None = None,
) -> str | None:
    if transfer.case_id is not None:
        if linked_case is not None and not linked_case.is_demo:
            linked_case.max_amount = max(linked_case.max_amount or 0, transfer.amount)
            record_account_for_case(
                db,
                case_id=linked_case.id,
                recipient_account=transfer.recipient_account,
                seen_at=transfer.created_at,
            )
        return transfer.case_id
    if verdict_data.get("risk_level") not in {"check", "danger"}:
        return None

    ts = now_iso()
    scenario = verdict_data.get("scenario")
    scenario_title = (
        str(scenario["name"]).strip()
        if isinstance(scenario, dict) and scenario.get("name")
        else ""
    )
    fallback_title = f"Chuyển tiền cho {transfer.recipient_name}".strip()
    title = (scenario_title or fallback_title or "Giao dịch cần kiểm tra")[:80]

    case_id = f"case-{uuid.uuid4().hex[:12]}"
    new_case = CaseModel(
        id=case_id,
        device_id=device_id,
        title=title,
        channel="other",
        created_at=ts,
        updated_at=ts,
        risk_level=verdict_data["risk_level"],
        scenario_json=json.dumps(scenario, ensure_ascii=False) if scenario else None,
        current_step_json=None,
        analysis_json=None,
        max_amount=transfer.amount,
        reported=False,
        is_demo=False,
    )
    db.add(new_case)
    db.flush()
    record_account_for_case(
        db,
        case_id=case_id,
        recipient_account=transfer.recipient_account,
        seen_at=ts,
    )
    transfer.case_id = case_id
    return case_id


def _extract_case_scenario_id(linked_case: CaseModel | None) -> str | None:
    if linked_case is None:
        return None
    if linked_case.scenario_json:
        try:
            scn = json.loads(linked_case.scenario_json)
            if isinstance(scn, dict) and scn.get("id"):
                return str(scn["id"])
        except ValueError:
            pass
    if linked_case.analysis_json:
        try:
            scn = json.loads(linked_case.analysis_json).get("scenario")
            if isinstance(scn, dict) and scn.get("id"):
                return str(scn["id"])
        except ValueError:
            pass
    return None


FINAL_STEP_WARNING_PREFIX = (
    "Hồ sơ này đã tới bước cuối của chiêu lừa, kẻ gian sắp đòi tiền. Bạn đừng chuyển tiền.\n\n"
)


def _extract_case_step(linked_case: CaseModel) -> tuple[int, int] | None:
    for raw_step in (linked_case.current_step_json, linked_case.analysis_json):
        if not raw_step:
            continue
        try:
            data = json.loads(raw_step)
        except ValueError:
            continue
        step = data.get("current_step") if isinstance(data, dict) and "current_step" in data else data
        if not isinstance(step, dict):
            continue
        idx = step.get("index")
        total = step.get("total")
        if (
            isinstance(idx, int)
            and not isinstance(idx, bool)
            and isinstance(total, int)
            and not isinstance(total, bool)
            and total > 0
            and idx >= 1
        ):
            return idx, total
    return None


def _scenario_total_steps(scenario_id: str | None, fallback_total: int | None = None) -> int | None:
    if scenario_id:
        try:
            from ai import analyze as ai_analyze  # type: ignore[import-not-found]

            sc_data = getattr(ai_analyze, "SCENARIOS", {}).get(scenario_id)
            if isinstance(sc_data, dict) and isinstance(sc_data.get("steps"), list):
                return len(sc_data["steps"])
        except Exception:  # noqa: BLE001
            pass
    return fallback_total


def _is_final_step_prediction_text(text: str) -> bool:
    return "đây là bước cuối" in " ".join(text.split()).casefold()


def _recall_prediction(db: Session, linked_case: CaseModel | None) -> str:
    """Nhắc lại dự đoán bước tiếp theo thật, hoặc khuyên ngắn khi hồ sơ đã ở bước cuối."""
    if linked_case is None:
        return ""

    case_step = _extract_case_step(linked_case)
    at_final_step = case_step is not None and case_step[0] >= case_step[1]

    latest = get_latest_prediction_for_case(db, linked_case.id)
    if latest is not None:
        if latest.status == "missed":
            return FINAL_STEP_WARNING_PREFIX if at_final_step else ""

        pred_text = latest.text.strip()
        total_steps = _scenario_total_steps(
            latest.scenario_id,
            case_step[1] if case_step is not None else None,
        )
        is_valid_pred = (
            bool(pred_text)
            and not _is_final_step_prediction_text(pred_text)
            and latest.predicted_step_index >= 1
            and (total_steps is None or latest.predicted_step_index <= total_steps)
        )
        if at_final_step:
            assert case_step is not None
            final_step_index = case_step[1]
            if (
                is_valid_pred
                and latest.status == "confirmed"
                and latest.predicted_step_index == final_step_index
            ):
                at = parse_iso_vn(latest.created_at)
                return (
                    f"Lúc {at:%H:%M} ngày {at:%d/%m}, hồ sơ này đã báo trước: "
                    f"{pred_text.rstrip('.')}, và họ đã làm đúng như vậy.\n\n"
                )
            return FINAL_STEP_WARNING_PREFIX

        if is_valid_pred:
            at = parse_iso_vn(latest.created_at)
            if latest.status == "confirmed":
                return (
                    f"Lúc {at:%H:%M} ngày {at:%d/%m}, hồ sơ này đã báo trước: "
                    f"{pred_text.rstrip('.')}, và họ đã làm đúng như vậy.\n\n"
                )
            return f"Lúc {at:%H:%M} ngày {at:%d/%m}, hồ sơ này đã báo trước: {pred_text}\n\n"
        return ""

    if at_final_step:
        return FINAL_STEP_WARNING_PREFIX

    if not linked_case.analysis_json:
        return ""
    try:
        prediction = json.loads(linked_case.analysis_json).get("next_step_prediction")
    except ValueError:
        return ""
    if not isinstance(prediction, str):
        return ""
    pred_clean = prediction.strip()
    if not pred_clean or _is_final_step_prediction_text(pred_clean):
        return ""
    at = parse_iso_vn(linked_case.updated_at)
    return f"Lúc {at:%H:%M} ngày {at:%d/%m}, hồ sơ này đã báo trước: {pred_clean}\n\n"


def _build_verdict_response(
    db: Session,
    *,
    device_id: str,
    transfer: TransferModel,
    result: dict[str, Any],
    linked_case: CaseModel | None = None,
) -> TransferVerdictResponse:
    # Đếm trước khi mở hồ sơ mới để không tự đếm chính giao dịch này
    seen_in_cases = count_other_risky_cases_for_account(
        db,
        transfer.recipient_account,
        exclude_case_id=transfer.case_id,
    )
    seen_scenarios = (
        summarize_other_cases_for_account(
            db, transfer.recipient_account, exclude_case_id=transfer.case_id
        )
        if seen_in_cases
        else []
    )
    answers = [t.answer for t in list_turns_for_transfer(db, transfer.id) if t.answer]
    isolation = isolation_alert(linked_case, answers=answers)
    effective_risk = result["risk_level"]
    if (seen_in_cases >= 1 or isolation is not None) and effective_risk == "safe":
        effective_risk = "check"
    effective_result = {**result, "risk_level": effective_risk}

    case_id = _auto_open_case_for_transfer(
        db,
        device_id=device_id,
        transfer=transfer,
        verdict_data=effective_result,
        linked_case=linked_case,
    )
    scenario_raw = effective_result.get("scenario")
    explanation = effective_result["explanation"]
    if effective_risk != "safe":
        explanation = _recall_prediction(db, linked_case) + explanation
    verdict = TransferVerdict(
        risk_level=effective_risk,
        scenario=ScenarioRef.model_validate(scenario_raw) if scenario_raw else None,
        explanation=explanation,
        request_screenshot=bool(effective_result.get("request_screenshot", False)),
        case_id=case_id,
        fallback=bool(result.get("fallback", False)),
        seen_in_cases=seen_in_cases,
        seen_scenarios=[ScenarioCount.model_validate(s) for s in seen_scenarios],
        isolation=IsolationAlert.model_validate(isolation) if isolation else None,
    )
    transfer.status = "verdict"
    transfer.verdict_json = verdict.model_dump_json()
    return TransferVerdictResponse(transfer_id=transfer.id, verdict=verdict)


@router.post(
    "/check",
    response_model=TransferStepResponse,
    dependencies=[Depends(require_ai_rate_limit)],
)
async def check_transfer(
    payload: TransferCheckRequest,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> TransferStepResponse:
    """Bắt đầu kiểm tra giao dịch trên màn hình chuyển tiền giả lập."""
    linked_case: CaseModel | None = None
    if payload.case_id is not None:
        linked_case = get_case_for_device(db, payload.case_id, device_id)
        if linked_case is None:
            raise AppError(404, "CASE_NOT_FOUND")
    else:
        linked_case = find_case_by_account_for_device(db, device_id, payload.recipient_account)

    effective_case_id = linked_case.id if linked_case is not None else None

    should_ask, rule_reasons = evaluate_transfer_rules(
        amount=payload.amount,
        recipient_account=payload.recipient_account,
        note=payload.note,
        device_id=device_id,
        case_id=effective_case_id,
        linked_case=linked_case,
        db=db,
    )

    if not should_ask:
        result: dict[str, Any] = {"status": "pass"}
    elif config.settings.use_mock_ai:
        mock_started = time.monotonic()
        result = transfer_check_mock(
            amount=payload.amount,
            recipient_name=payload.recipient_name,
            recipient_account=payload.recipient_account,
            note=payload.note,
            case_id=effective_case_id,
            answered_turns=[],
            force_ask=True,
        )
        ai_metrics.record(
            checkpoint="cp2",
            source="mock",
            status="ok",
            duration_ms=(time.monotonic() - mock_started) * 1000.0,
        )
    else:
        case_summary, has_case_evidence = _load_case_context(db, linked_case)
        scenario_vqs = load_scenario_verification_questions(
            _extract_case_scenario_id(linked_case)
        )
        started = time.monotonic()
        try:
            result = await run_transfer_check_async(
                amount=payload.amount,
                recipient_name=payload.recipient_name,
                recipient_account=payload.recipient_account,
                note=payload.note,
                rule_reasons=rule_reasons,
                qa_history=[],
                case_summary=case_summary,
                has_case_evidence=has_case_evidence,
                scenario_verification_questions=scenario_vqs,
                model=config.settings.llm_model or None,
            )
            # Lượt đầu luôn hỏi ít nhất một câu để người dùng tự nhận ra điểm bất thường,
            # kể cả khi model đã thấy rõ dấu hiệu lừa đảo và muốn kết luận ngay
            if result.get("status") != "question":
                logger.info("cp2 first turn: model skipped question, using scenario question")
                result = build_first_question(
                    note=payload.note,
                    scenario_id=_extract_case_scenario_id(linked_case),
                )
        except Exception as exc:  # noqa: BLE001
            reason = exc.code if isinstance(exc, AppError) else type(exc).__name__
            logger.warning(
                "fallback checkpoint=cp2 type=hard_rules reason=%s secs=%.2f",
                reason,
                time.monotonic() - started,
            )
            result = build_fallback_verdict(
                amount=payload.amount,
                note=payload.note,
                rule_reasons=rule_reasons,
                qa_history=[],
                linked_case=linked_case,
                has_case_evidence=has_case_evidence,
            )

    ts = now_iso()
    db_status = "asking" if result["status"] == "question" else result["status"]
    transfer = TransferModel(
        id=f"tr-{uuid.uuid4().hex[:12]}",
        device_id=device_id,
        case_id=effective_case_id,
        amount=payload.amount,
        recipient_name=payload.recipient_name,
        recipient_account=payload.recipient_account,
        note=payload.note,
        status=db_status,
        created_at=ts,
    )
    db.add(transfer)
    db.flush()
    recorded_entity = False
    if linked_case is not None and not linked_case.is_demo:
        recorded_entity = record_account_for_case(
            db,
            case_id=linked_case.id,
            recipient_account=payload.recipient_account,
            seen_at=ts,
        )

    if result["status"] == "pass":
        db.commit()
        if recorded_entity:
            invalidate_ops_clusters_cache()
        return TransferPassResponse(transfer_id=transfer.id)

    if result["status"] == "question":
        db.add(
            TransferTurnModel(
                id=f"turn-{uuid.uuid4().hex[:12]}",
                transfer_id=transfer.id,
                question_number=result["question_number"],
                question=result["question"],
                suggested_answers_json=json.dumps(
                    result["suggested_answers"], ensure_ascii=False
                ),
                answer=None,
                created_at=ts,
            )
        )
        db.commit()
        if recorded_entity:
            invalidate_ops_clusters_cache()
        return TransferQuestionResponse(
            transfer_id=transfer.id,
            question_number=result["question_number"],
            question=result["question"],
            suggested_answers=result["suggested_answers"],
        )

    response = _build_verdict_response(
        db,
        device_id=device_id,
        transfer=transfer,
        result=result,
        linked_case=linked_case,
    )
    db.commit()
    invalidate_ops_clusters_cache()
    return response


@router.post(
    "/{transfer_id}/answer",
    response_model=TransferStepResponse,
    dependencies=[Depends(require_ai_rate_limit)],
)
async def answer_transfer(
    transfer_id: str,
    payload: TransferAnswerRequest,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> TransferStepResponse:
    """Nhận câu trả lời cho lượt hỏi hiện tại và trả câu hỏi tiếp hoặc kết luận."""
    transfer = get_transfer_for_device(db, transfer_id, device_id)
    if transfer is None:
        raise AppError(404, "TRANSFER_NOT_FOUND")

    if transfer.status in {"pass", "verdict"}:
        raise AppError(409, "TRANSFER_FINISHED")

    turns = list_turns_for_transfer(db, transfer.id)
    pending_turn = next((t for t in reversed(turns) if t.answer is None), None)
    if pending_turn is None:
        raise AppError(409, "TRANSFER_FINISHED")

    answered_turns = [
        (t.question, t.answer) for t in turns if t.answer is not None
    ] + [(pending_turn.question, payload.answer)]

    linked_case = (
        get_case_for_device(db, transfer.case_id, device_id)
        if transfer.case_id is not None
        else None
    )
    _, rule_reasons = evaluate_transfer_rules(
        amount=transfer.amount,
        recipient_account=transfer.recipient_account,
        note=transfer.note,
        device_id=device_id,
        case_id=transfer.case_id,
        linked_case=linked_case,
        db=db,
    )
    case_summary, has_case_evidence = _load_case_context(db, linked_case)

    if config.settings.use_mock_ai:
        mock_started = time.monotonic()
        result = transfer_check_mock(
            amount=transfer.amount,
            recipient_name=transfer.recipient_name,
            recipient_account=transfer.recipient_account,
            note=transfer.note,
            case_id=transfer.case_id,
            answered_turns=answered_turns,
        )
        ai_metrics.record(
            checkpoint="cp2",
            source="mock",
            status="ok",
            duration_ms=(time.monotonic() - mock_started) * 1000.0,
        )
    else:
        scenario_vqs = load_scenario_verification_questions(
            _extract_case_scenario_id(linked_case)
        )
        started = time.monotonic()
        try:
            result = await run_transfer_check_async(
                amount=transfer.amount,
                recipient_name=transfer.recipient_name,
                recipient_account=transfer.recipient_account,
                note=transfer.note,
                rule_reasons=rule_reasons,
                qa_history=answered_turns,
                case_summary=case_summary,
                has_case_evidence=has_case_evidence,
                scenario_verification_questions=scenario_vqs,
                model=config.settings.llm_model or None,
            )
        except Exception as exc:  # noqa: BLE001
            reason = exc.code if isinstance(exc, AppError) else type(exc).__name__
            logger.warning(
                "fallback checkpoint=cp2 type=hard_rules reason=%s secs=%.2f",
                reason,
                time.monotonic() - started,
            )
            result = build_fallback_verdict(
                amount=transfer.amount,
                note=transfer.note,
                rule_reasons=rule_reasons,
                qa_history=answered_turns,
                linked_case=linked_case,
                has_case_evidence=has_case_evidence,
            )

    # Chặn cứng tối đa 3 câu hỏi: sau câu trả lời thứ 3 bắt buộc trả verdict
    if len(answered_turns) >= 3 and result["status"] == "question":
        result = coerce_verdict_after_max_questions(
            amount=transfer.amount,
            note=transfer.note,
            rule_reasons=rule_reasons,
            qa_history=answered_turns,
            linked_case=linked_case,
            has_case_evidence=has_case_evidence,
        )

    pending_turn.answer = payload.answer

    if result["status"] == "question":
        transfer.status = "asking"
        db.add(
            TransferTurnModel(
                id=f"turn-{uuid.uuid4().hex[:12]}",
                transfer_id=transfer.id,
                question_number=result["question_number"],
                question=result["question"],
                suggested_answers_json=json.dumps(
                    result["suggested_answers"], ensure_ascii=False
                ),
                answer=None,
                created_at=now_iso(),
            )
        )
        db.commit()
        return TransferQuestionResponse(
            transfer_id=transfer.id,
            question_number=result["question_number"],
            question=result["question"],
            suggested_answers=result["suggested_answers"],
        )

    response = _build_verdict_response(
        db,
        device_id=device_id,
        transfer=transfer,
        result=result,
        linked_case=linked_case,
    )
    db.commit()
    invalidate_ops_clusters_cache()
    return response


def _encode_cursor(created_at: str, transfer_id: str) -> str:
    raw = json.dumps([created_at, transfer_id], separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _decode_cursor(raw: str) -> tuple[str, str]:
    try:
        padded = raw + "=" * (-len(raw) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        data = json.loads(decoded)
        if (
            isinstance(data, list)
            and len(data) == 2
            and isinstance(data[0], str)
            and isinstance(data[1], str)
            and data[0]
            and data[1]
        ):
            return data[0], data[1]
    except (ValueError, UnicodeDecodeError):
        pass
    raise AppError(422, "VALIDATION_ERROR", "Con trỏ phân trang không hợp lệ.")


def _to_history_item(
    transfer: TransferModel, *, now: datetime | None = None
) -> TransferHistoryItem:
    risk_level: str | None = None
    scenario: ScenarioRef | None = None
    if transfer.verdict_json:
        try:
            verdict_data = json.loads(transfer.verdict_json)
            if isinstance(verdict_data, dict):
                raw_risk = verdict_data.get("risk_level")
                if raw_risk in {"safe", "check", "danger"}:
                    risk_level = raw_risk
                raw_scenario = verdict_data.get("scenario")
                if isinstance(raw_scenario, dict):
                    scenario = ScenarioRef.model_validate(raw_scenario)
        except (ValueError, TypeError):
            pass

    outcome = (
        transfer.outcome if transfer.outcome in {"sent", "cancelled", "scheduled"} else None
    )
    if outcome == "scheduled" and _is_scheduled_due(transfer, now=now):
        outcome = "sent"
    status = transfer.status if transfer.status in {"pass", "asking", "verdict"} else "verdict"

    return TransferHistoryItem(
        id=transfer.id,
        created_at=transfer.created_at,
        amount=transfer.amount,
        recipient_name=transfer.recipient_name,
        recipient_account=mask_account(transfer.recipient_account),
        status=status,  # type: ignore[arg-type]
        risk_level=risk_level,  # type: ignore[arg-type]
        scenario=scenario,
        case_id=transfer.case_id,
        outcome=outcome,  # type: ignore[arg-type]
        scheduled_at=transfer.scheduled_at,
    )


def _is_scheduled_due(transfer: TransferModel, *, now: datetime | None = None) -> bool:
    """Kiểm tra giao dịch chuyển chậm đã đến hoặc quá giờ hẹn hay chưa (chỉ đọc)."""
    if transfer.outcome != "scheduled" or not transfer.scheduled_at:
        return False
    ref_now = now if now is not None else now_vn()
    try:
        return parse_iso_vn(transfer.scheduled_at) <= ref_now
    except ValueError:
        return False


def _settle_single_if_due(
    db: Session, transfer_id: str, device_id: str, now_ts: str
) -> None:
    """Chốt nguyên tử một giao dịch chuyển chậm đã đến hạn sang sent."""
    res = db.execute(
        update(TransferModel)
        .where(
            TransferModel.id == transfer_id,
            TransferModel.device_id == device_id,
            TransferModel.outcome == "scheduled",
            TransferModel.scheduled_at.is_not(None),
            TransferModel.scheduled_at <= now_ts,
        )
        .values(outcome="sent")
        .execution_options(synchronize_session=False)
    )
    if (res.rowcount or 0) > 0:
        db.commit()
    else:
        db.rollback()


@router.get("", response_model=ListTransfersResponse)
def list_transfers(
    limit: int = Query(default=20, ge=1, le=100),
    cursor: str | None = Query(default=None),
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> ListTransfersResponse:
    """Lấy danh sách giao dịch của thiết bị, mới nhất đứng trước."""
    decoded_cursor = _decode_cursor(cursor) if cursor else None
    rows = list_transfers_for_device(db, device_id, limit=limit, cursor=decoded_cursor)
    has_more = len(rows) > limit
    page = rows[:limit]
    ref_now = now_vn()
    next_cursor = _encode_cursor(page[-1].created_at, page[-1].id) if has_more else None
    return ListTransfersResponse(
        items=[_to_history_item(row, now=ref_now) for row in page],
        next_cursor=next_cursor,
    )


@router.post("/{transfer_id}/outcome", response_model=TransferHistoryItem)
def record_transfer_outcome(
    transfer_id: str,
    payload: TransferOutcomeRequest,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> TransferHistoryItem:
    """Ghi nhận quyết định của người dùng: chuyển ngay, hủy, hoặc chuyển chậm.

    Chuyển chậm (`scheduled`): tiền chờ `delayed_transfer_seconds` rồi mới đi. Trong lúc chờ
    người dùng hủy được hoặc bấm chuyển ngay. Hết giờ thì giao dịch thành `sent` và không hủy
    được nữa.
    """
    now_dt = now_vn()
    now_ts = format_iso_vn(now_dt)

    transfer = get_transfer_for_device(db, transfer_id, device_id)
    if transfer is None:
        raise AppError(404, "TRANSFER_NOT_FOUND")

    if transfer.scheduled_at and transfer.outcome == "sent":
        if payload.outcome != "sent":
            # Đã hết giờ chờ: tiền đã đi, không quay lại được
            raise AppError(409, "TRANSFER_ALREADY_SENT")
        return _to_history_item(transfer, now=now_dt)

    if transfer.outcome == "scheduled":
        if payload.outcome == "scheduled":
            if _is_scheduled_due(transfer, now=now_dt):
                _settle_single_if_due(db, transfer_id, device_id, now_ts)
                raise AppError(409, "TRANSFER_ALREADY_SENT")
            return _to_history_item(transfer, now=now_dt)

        values: dict[str, Any] = {"outcome": payload.outcome}
        if payload.outcome == "sent":
            # Chuyển ngay trong lúc chờ: ghi lại giờ tiền đi thật
            values["scheduled_at"] = now_ts

        res = db.execute(
            update(TransferModel)
            .where(
                TransferModel.id == transfer_id,
                TransferModel.device_id == device_id,
                TransferModel.outcome == "scheduled",
                or_(
                    TransferModel.scheduled_at.is_(None),
                    TransferModel.scheduled_at > now_ts,
                ),
            )
            .values(**values)
            .execution_options(synchronize_session=False)
        )
        if (res.rowcount or 0) > 0:
            db.commit()
            db.expire_all()
            updated_transfer = get_transfer_for_device(db, transfer_id, device_id)
            assert updated_transfer is not None
            return _to_history_item(updated_transfer, now=now_dt)

        db.rollback()
        db.expire_all()
        reloaded = get_transfer_for_device(db, transfer_id, device_id)
        if reloaded is None:
            raise AppError(404, "TRANSFER_NOT_FOUND")
        if reloaded.outcome == "sent":
            if payload.outcome != "sent":
                raise AppError(409, "TRANSFER_ALREADY_SENT")
            return _to_history_item(reloaded, now=now_dt)
        if _is_scheduled_due(reloaded, now=now_dt):
            _settle_single_if_due(db, transfer_id, device_id, now_ts)
            if payload.outcome != "sent":
                raise AppError(409, "TRANSFER_ALREADY_SENT")
            db.expire_all()
            settled = get_transfer_for_device(db, transfer_id, device_id)
            assert settled is not None
            return _to_history_item(settled, now=now_dt)
        if reloaded.outcome == payload.outcome:
            return _to_history_item(reloaded, now=now_dt)
        transfer = reloaded

    if payload.outcome == "scheduled":
        due = now_dt + timedelta(seconds=config.settings.delayed_transfer_seconds)
        transfer.scheduled_at = format_iso_vn(due)
    transfer.outcome = payload.outcome
    db.commit()
    db.refresh(transfer)
    return _to_history_item(transfer, now=now_dt)
