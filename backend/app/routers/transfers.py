"""Router kiểm tra giao dịch chuyển tiền (Checkpoint 2)."""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import config
from app.db import get_db
from app.deps import require_device_id
from app.errors import AppError
from app.models import (
    CaseModel,
    TransferModel,
    TransferTurnModel,
    get_case_for_device,
    get_transfer_for_device,
    list_turns_for_transfer,
)
from app.schemas import (
    ScenarioRef,
    TransferAnswerRequest,
    TransferCheckRequest,
    TransferPassResponse,
    TransferQuestionResponse,
    TransferStepResponse,
    TransferVerdict,
    TransferVerdictResponse,
)
from app.services.mock_ai import transfer_check_mock
from app.services.transfer_rules import evaluate_transfer_rules
from app.time_utils import now_iso

router = APIRouter(
    prefix="/api/transfers",
    tags=["transfers"],
    dependencies=[Depends(require_device_id)],
)


def _auto_open_case_for_transfer(
    db: Session,
    *,
    device_id: str,
    transfer: TransferModel,
    verdict_data: dict[str, Any],
) -> str | None:
    if transfer.case_id is not None:
        return transfer.case_id
    if verdict_data.get("risk_level") == "safe":
        return None

    ts = now_iso()
    scenario = verdict_data.get("scenario")
    case_id = f"case-{uuid.uuid4().hex[:12]}"
    title = f"Chuyển tiền cho {transfer.recipient_name}".strip()[:80]
    new_case = CaseModel(
        id=case_id,
        device_id=device_id,
        title=title or "Giao dịch cần kiểm tra",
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
    transfer.case_id = case_id
    return case_id


def _build_verdict_response(
    db: Session,
    *,
    device_id: str,
    transfer: TransferModel,
    result: dict[str, Any],
) -> TransferVerdictResponse:
    case_id = _auto_open_case_for_transfer(
        db,
        device_id=device_id,
        transfer=transfer,
        verdict_data=result,
    )
    scenario_raw = result.get("scenario")
    verdict = TransferVerdict(
        risk_level=result["risk_level"],
        scenario=ScenarioRef.model_validate(scenario_raw) if scenario_raw else None,
        explanation=result["explanation"],
        request_screenshot=bool(result.get("request_screenshot", False)),
        case_id=case_id,
    )
    transfer.status = "verdict"
    transfer.verdict_json = verdict.model_dump_json()
    return TransferVerdictResponse(transfer_id=transfer.id, verdict=verdict)


@router.post("/check", response_model=TransferStepResponse)
def check_transfer(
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

    should_ask, _reasons = evaluate_transfer_rules(
        amount=payload.amount,
        recipient_account=payload.recipient_account,
        note=payload.note,
        device_id=device_id,
        case_id=payload.case_id,
        linked_case=linked_case,
        db=db,
    )

    if not should_ask:
        result: dict[str, Any] = {"status": "pass"}
    elif not config.settings.use_mock_ai:
        raise AppError(503, "AI_UNAVAILABLE")
    else:
        result = transfer_check_mock(
            amount=payload.amount,
            recipient_name=payload.recipient_name,
            recipient_account=payload.recipient_account,
            note=payload.note,
            case_id=payload.case_id,
            answered_turns=[],
            force_ask=True,
        )

    ts = now_iso()
    transfer = TransferModel(
        id=f"tr-{uuid.uuid4().hex[:12]}",
        device_id=device_id,
        case_id=payload.case_id,
        amount=payload.amount,
        recipient_name=payload.recipient_name,
        recipient_account=payload.recipient_account,
        note=payload.note,
        status=result["status"],
        created_at=ts,
    )
    db.add(transfer)
    db.flush()

    if result["status"] == "pass":
        db.commit()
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
    )
    db.commit()
    return response


@router.post("/{transfer_id}/answer", response_model=TransferStepResponse)
def answer_transfer(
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

    if not config.settings.use_mock_ai:
        raise AppError(503, "AI_UNAVAILABLE")

    turns = list_turns_for_transfer(db, transfer.id)
    pending_turn = next((t for t in reversed(turns) if t.answer is None), None)
    if pending_turn is None:
        raise AppError(409, "TRANSFER_FINISHED")

    pending_turn.answer = payload.answer
    answered_turns = [(t.question, t.answer) for t in turns if t.answer is not None]

    result = transfer_check_mock(
        amount=transfer.amount,
        recipient_name=transfer.recipient_name,
        recipient_account=transfer.recipient_account,
        note=transfer.note,
        case_id=transfer.case_id,
        answered_turns=answered_turns,
    )

    # Bảo đảm sau câu thứ 3 luôn trả verdict
    if len(answered_turns) >= 3 and result["status"] == "question":
        result = transfer_check_mock(
            amount=transfer.amount,
            recipient_name=transfer.recipient_name,
            recipient_account=transfer.recipient_account,
            note=transfer.note,
            case_id=transfer.case_id,
            answered_turns=answered_turns[:2],
        )

    if result["status"] == "question":
        transfer.status = "question"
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
    )
    db.commit()
    return response
