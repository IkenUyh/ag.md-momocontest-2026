"""Nạp sẵn dữ liệu hồ sơ demo (is_demo=true) khi khởi động ứng dụng."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy.orm import Session

from app.models import CaseModel, EvidenceModel, PredictionModel, ShareModel
from app.seed_more import more_demo_specs
from app.services.cases_service import compute_max_amount, merge_analysis
from app.services.entities import record_entities_for_evidence


def _make_analysis(**overrides: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "messages": [],
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": []},
        "scenario": None,
        "current_step": None,
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": "safe",
        "advice": [],
        "verification_question": None,
        "link_checks": [],
    }
    base.update(overrides)
    return base


def _demo_seed_specs() -> list[dict[str, Any]]:
    police_scenario = {
        "id": "gia-danh-cong-an",
        "name": "Giả danh công an điều tra",
        "confidence": 0.91,
    }
    # Tên bước lấy đúng theo ai/scenarios/gia-danh-cong-an.json
    police_step = {"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"}

    police_ev1 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": (
                    "Tôi là Đại úy Trần Văn Giả, Phòng Cảnh sát Hình sự. "
                    "Số điện thoại 0900 000 001 của bà đang liên quan đến một đường dây rửa tiền."
                ),
                "step_index": 1,
                "sent_at": "2026-11-23T08:55:00+07:00",
            },
            {
                "sender": "me",
                "text": "Tôi không biết gì về chuyện này cả.",
                "step_index": None,
                "sent_at": "2026-11-23T08:56:00+07:00",
            },
            {
                "sender": "other",
                "text": "Bà kết bạn Zalo với tôi để nhận giấy triệu tập. Nếu không hợp tác, bà sẽ bị bắt tạm giam.",
                "step_index": 2,
                "sent_at": "2026-11-23T08:58:00+07:00",
            },
        ],
        entities={"amounts": [], "accounts": [], "links": [], "phones": ["0900 000 001"]},
        scenario={"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.72},
        current_step={"index": 2, "total": 5, "name": "Báo nạn nhân dính vụ án"},
        next_step_prediction="Đe dọa, ép giữ bí mật, dặn tuyệt đối không kể với người nhà.",
        flagged_sentences=[
            {
                "quote": "Số điện thoại 0900 000 001 của bà đang liên quan đến một đường dây rửa tiền.",
                "tactic": "Giả danh cơ quan chức năng",
                "explanation": "Công an không báo tin vụ án qua điện thoại cho người lạ.",
            },
            {
                "quote": "Nếu không hợp tác, bà sẽ bị bắt tạm giam.",
                "tactic": "Đe dọa, gây hoảng sợ",
                "explanation": "Câu dọa bắt khiến người nghe sợ và làm theo mà không kịp suy nghĩ.",
            },
        ],
        risk_level="danger",
        advice=["Công an không làm việc qua Zalo và không gửi giấy triệu tập qua tin nhắn."],
        verification_question="Anh cho tôi xin đơn vị công tác, tôi sẽ tự đến trụ sở công an phường để làm việc trực tiếp.",
    )

    police_ev2 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Đây là lệnh bắt tạm giam của Viện kiểm sát. [ảnh văn bản có con dấu đỏ]",
                "step_index": 2,
                "sent_at": None,
            },
            {
                "sender": "other",
                "text": "Vụ án đang điều tra bí mật. Tuyệt đối không được kể với người nhà, kể cả con cái.",
                "step_index": 3,
                "sent_at": None,
            },
            {
                "sender": "me",
                "text": "Vậy giờ tôi phải làm gì?",
                "step_index": None,
                "sent_at": None,
            },
            {
                "sender": "other",
                "text": "Bà cài ứng dụng theo link này để khai báo: http://bocongan-xacminh.example/khai-bao",
                "step_index": 4,
                "sent_at": None,
            },
        ],
        entities={
            "amounts": [],
            "accounts": [],
            "links": ["http://bocongan-xacminh.example/khai-bao"],
            "phones": [],
        },
        scenario=police_scenario,
        current_step=police_step,
        next_step_prediction='Kẻ gian sẽ đòi bạn chuyển tiền vào một "tài khoản tạm giữ" để chứng minh trong sạch.',
        flagged_sentences=[
            {
                "quote": "Tuyệt đối không được kể với người nhà, kể cả con cái.",
                "tactic": "Cô lập nạn nhân",
                "explanation": "Kẻ gian sợ người nhà phát hiện nên bắt giữ bí mật.",
            },
            {
                "quote": "Bà cài ứng dụng theo link này để khai báo",
                "tactic": "Dụ cài ứng dụng chiếm quyền điều khiển",
                "explanation": "Ứng dụng lạ có thể đọc tin nhắn, lấy mã OTP và điều khiển điện thoại.",
            },
        ],
        risk_level="danger",
        advice=[
            "Không cài ứng dụng từ link lạ, không đọc mã OTP cho bất kỳ ai.",
            "Kể ngay với người thân. Kẻ gian dặn giữ bí mật chính vì sợ điều này.",
        ],
        verification_question="Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước đã.",
        link_checks=[
            {
                "url": "http://bocongan-xacminh.example/khai-bao",
                "verdict": "dangerous",
                "reason": "Tên miền không phải của cơ quan nhà nước (.gov.vn).",
            }
        ],
    )

    invest_scenario = {
        "id": "dau-tu-sinh-loi",
        "name": "Lừa đầu tư sinh lời cao",
        "confidence": 0.95,
    }
    invest_ev1 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Chào anh, em là Lê Thị Giả, thấy anh trong nhóm cây cảnh nên kết bạn ạ.",
                "step_index": 1,
                "sent_at": "2026-11-15T20:10:00+07:00",
            },
            {
                "sender": "other",
                "text": "Dạo này em có chơi đầu tư, tháng nào cũng lời thêm vài triệu, nhàn lắm anh.",
                "step_index": 1,
                "sent_at": "2026-11-15T20:15:00+07:00",
            },
        ],
        scenario={"id": "dau-tu-sinh-loi", "name": "Lừa đầu tư sinh lời cao", "confidence": 0.35},
        current_step={"index": 1, "total": 5, "name": "Làm quen, tạo thiện cảm"},
        next_step_prediction="Người này sẽ rủ bạn vào một nhóm hoặc ứng dụng đầu tư.",
        flagged_sentences=[
            {
                "quote": "tháng nào cũng lời thêm vài triệu, nhàn lắm anh",
                "tactic": "Khoe lợi nhuận dễ dàng",
                "explanation": "Người lạ chủ động khoe tiền lời là cách mở đầu thường gặp của lừa đầu tư.",
            }
        ],
        risk_level="check",
        advice=["Cẩn thận với người lạ chủ động kết bạn rồi nói chuyện kiếm tiền."],
        verification_question="Em đầu tư qua công ty nào, có giấy phép ở đâu để anh tự tra?",
    )
    invest_ev2 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Anh vào nhóm Tài Chính với em nhé: http://taichinh-vip.example/moi",
                "step_index": 2,
                "sent_at": "2026-11-17T18:50:00+07:00",
            },
            {
                "sender": "other",
                "text": "Nạp thử 500.000đ thôi anh, thầy cam kết lãi 30% mỗi tuần.",
                "step_index": 2,
                "sent_at": "2026-11-17T18:52:00+07:00",
            },
        ],
        entities={
            "amounts": [500_000],
            "accounts": [],
            "links": ["http://taichinh-vip.example/moi"],
            "phones": [],
        },
        scenario={"id": "dau-tu-sinh-loi", "name": "Lừa đầu tư sinh lời cao", "confidence": 0.68},
        current_step={"index": 2, "total": 5, "name": "Mời vào nhóm đầu tư"},
        next_step_prediction="Sau lần nạp đầu, bạn sẽ được cho rút một khoản lời nhỏ để tin tưởng.",
        flagged_sentences=[
            {
                "quote": "thầy cam kết lãi 30% mỗi tuần",
                "tactic": "Hứa lợi nhuận phi lý",
                "explanation": "Không có kênh đầu tư hợp pháp nào cam kết lãi 30% mỗi tuần.",
            }
        ],
        risk_level="danger",
        advice=["Không nạp tiền vào ứng dụng hoặc trang web chưa được cấp phép."],
        link_checks=[
            {
                "url": "http://taichinh-vip.example/moi",
                "verdict": "suspicious",
                "reason": "Tên miền chưa được cấp phép hoạt động đầu tư.",
            }
        ],
    )
    invest_ev3 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Đợt này thầy mở gói VIP 2.000.000đ, lãi gấp đôi, chỉ còn 3 suất.",
                "step_index": 3,
                "sent_at": "2026-11-19T08:07:00+07:00",
            }
        ],
        entities={"amounts": [2_000_000], "accounts": [], "links": [], "phones": []},
        scenario={"id": "dau-tu-sinh-loi", "name": "Lừa đầu tư sinh lời cao", "confidence": 0.84},
        current_step={"index": 3, "total": 5, "name": "Cho thắng nhỏ, rút được tiền"},
        next_step_prediction="Kẻ gian sẽ đòi nạp số tiền lớn hơn và bắt đầu không cho rút.",
        flagged_sentences=[
            {
                "quote": "chỉ còn 3 suất",
                "tactic": "Tạo khan hiếm, giục quyết nhanh",
                "explanation": "Giới hạn suất để bạn vội nạp tiền mà không kịp hỏi ai.",
            }
        ],
        risk_level="danger",
        advice=["Rút được khoản nhỏ không chứng minh nơi này uy tín."],
    )
    invest_ev4 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Anh nộp phí mở khóa 30.000.000đ vào số 0000 1111 2222 Ngân hàng Giả Lập, chủ tài khoản NGUYEN VAN GIA.",
                "step_index": 4,
                "sent_at": "2026-11-22T21:25:00+07:00",
            }
        ],
        entities={
            "amounts": [30_000_000],
            "accounts": ["0000 1111 2222 (Ngân hàng Giả Lập)"],
            "links": [],
            "phones": [],
        },
        scenario=invest_scenario,
        current_step={"index": 4, "total": 5, "name": "Đòi nạp thêm mới cho rút"},
        next_step_prediction="Nếu nộp thêm, kẻ gian sẽ tiếp tục nghĩ ra phí khác rồi chặn liên lạc.",
        flagged_sentences=[
            {
                "quote": "Anh nộp phí mở khóa 30.000.000đ",
                "tactic": "Đòi phí để rút tiền",
                "explanation": "Nơi đầu tư thật không bắt nộp thêm tiền mới cho rút.",
            }
        ],
        risk_level="danger",
        advice=[
            "Đừng nộp thêm tiền. Giữ lại toàn bộ tin nhắn và biên lai để trình báo.",
        ],
        verification_question="Cho anh xin tên công ty và mã số doanh nghiệp để tự tra cứu.",
    )

    safe_ev1 = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Tối nay cả nhà qua ăn cơm nhé, nhớ mang theo hộp bánh hôm trước.",
                "step_index": None,
                "sent_at": None,
            },
            {
                "sender": "me",
                "text": "Dạ, khoảng 7 giờ con qua.",
                "step_index": None,
                "sent_at": None,
            },
        ],
        risk_level="safe",
        advice=["Chưa thấy dấu hiệu lừa đảo trong đoạn tin nhắn này."],
    )

    return [
        {
            "id": "demo-cong-an",
            "title": "Người tự xưng công an",
            "channel": "zalo",
            "created_at": "2026-11-23T09:10:00+07:00",
            "updated_at": "2026-11-23T10:06:00+07:00",
            "evidences": [
                {
                    "id": "ev-cong-an-1",
                    "kind": "text",
                    "created_at": "2026-11-23T09:12:00+07:00",
                    "preview": "Tôi là Đại úy Trần Văn Giả, Phòng Cảnh sát Hình sự…",
                    "image_stored": False,
                    "analysis": police_ev1,
                },
                {
                    "id": "ev-cong-an-2",
                    "kind": "image",
                    "created_at": "2026-11-23T10:05:00+07:00",
                    "preview": "/mock/chat-cong-an.svg",
                    "image_stored": True,
                    "analysis": police_ev2,
                },
            ],
        },
        {
            "id": "demo-dau-tu",
            "title": "Nhóm đầu tư lãi cao",
            "channel": "messenger",
            "created_at": "2026-11-15T20:30:00+07:00",
            "updated_at": "2026-11-22T21:40:00+07:00",
            "evidences": [
                {
                    "id": "ev-dau-tu-1",
                    "kind": "text",
                    "created_at": "2026-11-15T20:31:00+07:00",
                    "preview": "Chào anh, em là Lê Thị Giả, thấy anh trong nhóm cây cảnh…",
                    "image_stored": False,
                    "analysis": invest_ev1,
                },
                {
                    "id": "ev-dau-tu-2",
                    "kind": "link",
                    "created_at": "2026-11-17T19:05:00+07:00",
                    "preview": "http://taichinh-vip.example/moi",
                    "image_stored": False,
                    "analysis": invest_ev2,
                },
                {
                    "id": "ev-dau-tu-3",
                    "kind": "image",
                    "created_at": "2026-11-19T08:20:00+07:00",
                    "preview": None,
                    "image_stored": False,
                    "analysis": invest_ev3,
                },
                {
                    "id": "ev-dau-tu-4",
                    "kind": "image",
                    "created_at": "2026-11-22T21:40:00+07:00",
                    "preview": None,
                    "image_stored": False,
                    "analysis": invest_ev4,
                },
            ],
        },
        {
            "id": "demo-an-toan",
            "title": "Tin nhắn của chị họ",
            "channel": "sms",
            "created_at": "2026-11-24T16:00:00+07:00",
            "updated_at": "2026-11-24T16:01:00+07:00",
            "evidences": [
                {
                    "id": "ev-an-toan-1",
                    "kind": "text",
                    "created_at": "2026-11-24T16:01:00+07:00",
                    "preview": "Tối nay cả nhà qua ăn cơm nhé…",
                    "image_stored": False,
                    "analysis": safe_ev1,
                }
            ],
        },
        # Mỗi kịch bản còn lại một hồ sơ, xem seed_more.py
        *more_demo_specs(),
    ]


OPS_DEMO_DEVICE = "demo-ops"


def _ops_cluster_seed_specs() -> list[dict[str, Any]]:
    """Hai hồ sơ mẫu của "người dùng khác", chỉ hiện ở trang vận hành để minh họa cụm đường dây.

    Cùng số 0900 000 001 với demo-cong-an và cùng tài khoản 0000 1111 2222 với demo-dau-tu,
    nên trang vận hành gom được 4 hồ sơ thành một cụm. Không hiện trong danh sách hồ sơ của
    người dùng (device_id khác "demo").
    """
    police = {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.88}
    vneid_ev = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Tôi là cán bộ công an phường, tài khoản VNeID của chị chưa chuẩn hóa dữ liệu, sau ngày 30 sẽ bị khóa.",
                "step_index": 1,
                "sent_at": "2026-11-25T09:02:00+07:00",
            },
            {
                "sender": "other",
                "text": "Chị cài bản cập nhật tại http://vneid-capnhat.example/vneid.apk rồi quét khuôn mặt theo hướng dẫn.",
                "step_index": 4,
                "sent_at": "2026-11-25T09:05:00+07:00",
            },
        ],
        entities={
            "amounts": [],
            "accounts": [],
            "links": ["http://vneid-capnhat.example/vneid.apk"],
            "phones": ["0900 000 001"],
        },
        scenario=police,
        current_step={"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"},
        risk_level="danger",
    )
    hold_ev = _make_analysis(
        messages=[
            {
                "sender": "other",
                "text": "Căn cước của anh đang dính vụ rửa tiền, không được nói với ai trong nhà.",
                "step_index": 3,
                "sent_at": "2026-11-26T14:10:00+07:00",
            },
            {
                "sender": "other",
                "text": "Anh chuyển 60.000.000đ vào tài khoản tạm giữ 0000 1111 2222 để xác minh, xong hoàn lại.",
                "step_index": 5,
                "sent_at": "2026-11-26T14:20:00+07:00",
            },
        ],
        entities={
            "amounts": [60_000_000],
            "accounts": ["0000 1111 2222"],
            "links": [],
            "phones": ["0900 000 001"],
        },
        scenario=police,
        current_step={"index": 5, "total": 5, "name": "Đòi chuyển tiền vào tài khoản tạm giữ"},
        risk_level="danger",
    )
    return [
        {
            "id": "ops-mau-vneid",
            "device_id": OPS_DEMO_DEVICE,
            "title": "Công an phường gọi về VNeID",
            "channel": "call",
            "created_at": "2026-11-25T09:00:00+07:00",
            "updated_at": "2026-11-25T09:06:00+07:00",
            "evidences": [
                {
                    "id": "ev-ops-mau-vneid-1",
                    "kind": "text",
                    "created_at": "2026-11-25T09:06:00+07:00",
                    "preview": "Tài khoản VNeID của chị chưa chuẩn hóa dữ liệu…",
                    "image_stored": False,
                    "analysis": vneid_ev,
                }
            ],
        },
        {
            "id": "ops-mau-tam-giu",
            "device_id": OPS_DEMO_DEVICE,
            "title": "Tài khoản tạm giữ",
            "channel": "zalo",
            "created_at": "2026-11-26T14:05:00+07:00",
            "updated_at": "2026-11-26T14:21:00+07:00",
            "evidences": [
                {
                    "id": "ev-ops-mau-tam-giu-1",
                    "kind": "text",
                    "created_at": "2026-11-26T14:21:00+07:00",
                    "preview": "Căn cước của anh đang dính vụ rửa tiền…",
                    "image_stored": False,
                    "analysis": hold_ev,
                }
            ],
        },
    ]


def _sync_demo_case(db: Session, spec: dict[str, Any]) -> None:
    """Đưa hồ sơ demo đã có về đúng spec (kịch bản, bước, phân tích từng bằng chứng).

    Hồ sơ demo bị khóa, người dùng không sửa được, nên ghi đè theo spec là an toàn. Nhờ vậy
    sửa dữ liệu mẫu ở đây thì DB đã deploy cũng nhận bản mới khi khởi động lại.
    """
    row = db.get(CaseModel, spec["id"])
    if row is None or not row.is_demo:
        return
    merged: dict[str, Any] | None = None
    max_amount: int | None = None
    for ev in spec["evidences"]:
        merged = merge_analysis(merged, ev["analysis"])
        max_amount = compute_max_amount(ev["analysis"], max_amount)
        ev_row = db.get(EvidenceModel, ev["id"])
        if ev_row is not None:
            ev_row.analysis_json = json.dumps(ev["analysis"], ensure_ascii=False)
    if merged is None:
        return
    row.risk_level = merged.get("risk_level", "safe")
    row.scenario_json = json.dumps(merged["scenario"], ensure_ascii=False) if merged.get("scenario") else None
    row.current_step_json = (
        json.dumps(merged["current_step"], ensure_ascii=False) if merged.get("current_step") else None
    )
    row.analysis_json = json.dumps(merged, ensure_ascii=False)
    row.max_amount = max_amount


def seed_demo_data(db: Session) -> None:
    """Chèn các hồ sơ demo và link chia sẻ mẫu nếu chưa có trong cơ sở dữ liệu."""
    for spec in _demo_seed_specs() + _ops_cluster_seed_specs():
        existing = db.get(CaseModel, spec["id"])
        if existing is None:
            merged: dict[str, Any] | None = None
            max_amount: int | None = None
            for ev in spec["evidences"]:
                merged = merge_analysis(merged, ev["analysis"])
                max_amount = compute_max_amount(ev["analysis"], max_amount)

            case_row = CaseModel(
                id=spec["id"],
                device_id=spec.get("device_id", "demo"),
                title=spec["title"],
                channel=spec["channel"],
                created_at=spec["created_at"],
                updated_at=spec["updated_at"],
                risk_level=(merged or {}).get("risk_level", "safe"),
                scenario_json=json.dumps(merged["scenario"], ensure_ascii=False)
                if merged and merged.get("scenario")
                else None,
                current_step_json=json.dumps(merged["current_step"], ensure_ascii=False)
                if merged and merged.get("current_step")
                else None,
                analysis_json=json.dumps(merged, ensure_ascii=False) if merged else None,
                max_amount=max_amount,
                reported=False,
                is_demo=True,
            )
            db.add(case_row)
            db.flush()

            for ev in spec["evidences"]:
                db.add(
                    EvidenceModel(
                        id=ev["id"],
                        case_id=spec["id"],
                        kind=ev["kind"],
                        created_at=ev["created_at"],
                        preview=ev["preview"],
                        image_stored=ev["image_stored"],
                        file_path=None,
                        analysis_json=json.dumps(ev["analysis"], ensure_ascii=False),
                    )
                )
            db.flush()

        # Ghi cả cho hồ sơ demo đã có từ trước khi có bảng case_entities, để /ops gom được cụm.
        # Thực thể đã có thì bỏ qua, nên gọi lại nhiều lần không sinh bản trùng.
        for ev in spec["evidences"]:
            record_entities_for_evidence(
                db,
                case_id=spec["id"],
                evidence_id=ev["id"] if db.get(EvidenceModel, ev["id"]) is not None else None,
                analysis=ev["analysis"],
                seen_at=ev["created_at"],
            )

    demo_shares = [
        {
            "token": "demo-share-cong-an",
            "case_id": "demo-cong-an",
            "created_at": "2026-11-23T10:10:00+07:00",
            "expires_at": "2026-12-31T23:59:00+07:00",
        },
        {
            "token": "demo-share-het-han",
            "case_id": "demo-cong-an",
            "created_at": "2026-10-25T10:10:00+07:00",
            "expires_at": "2026-11-01T00:00:00+07:00",
        },
    ]
    for s in demo_shares:
        if db.get(ShareModel, s["token"]) is None and db.get(CaseModel, s["case_id"]) is not None:
            db.add(
                ShareModel(
                    token=s["token"],
                    case_id=s["case_id"],
                    created_at=s["created_at"],
                    expires_at=s["expires_at"],
                )
            )

    demo_predictions = [
        {
            "id": "pred-demo-cong-an-1",
            "case_id": "demo-cong-an",
            "evidence_id": "ev-cong-an-1",
            "scenario_id": "gia-danh-cong-an",
            "predicted_step_index": 3,
            "text": "Đe dọa, ép giữ bí mật, dặn tuyệt đối không kể với người nhà.",
            "created_at": "2026-11-23T09:12:00+07:00",
            "status": "confirmed",
            "confirmed_by_evidence_id": "ev-cong-an-2",
            "confirmed_at": "2026-11-23T10:05:00+07:00",
        },
        {
            "id": "pred-demo-cong-an-2",
            "case_id": "demo-cong-an",
            "evidence_id": "ev-cong-an-2",
            "scenario_id": "gia-danh-cong-an",
            "predicted_step_index": 5,
            "text": 'Kẻ gian sẽ đòi bạn chuyển tiền vào một "tài khoản tạm giữ" để chứng minh trong sạch.',
            "created_at": "2026-11-23T10:05:00+07:00",
            "status": "pending",
            "confirmed_by_evidence_id": None,
            "confirmed_at": None,
        },
    ]
    for spec in _demo_seed_specs():
        _sync_demo_case(db, spec)

    for p in demo_predictions:
        existing_pred = db.get(PredictionModel, p["id"])
        if existing_pred is not None:
            existing_pred.predicted_step_index = p["predicted_step_index"]
            existing_pred.text = p["text"]
            continue
        if (
            db.get(PredictionModel, p["id"]) is None
            and db.get(CaseModel, p["case_id"]) is not None
            and db.get(EvidenceModel, p["evidence_id"]) is not None
        ):
            db.add(
                PredictionModel(
                    id=p["id"],
                    case_id=p["case_id"],
                    evidence_id=p["evidence_id"],
                    scenario_id=p["scenario_id"],
                    predicted_step_index=p["predicted_step_index"],
                    text=p["text"],
                    created_at=p["created_at"],
                    status=p["status"],
                    confirmed_by_evidence_id=p["confirmed_by_evidence_id"],
                    confirmed_at=p["confirmed_at"],
                )
            )

    db.commit()

