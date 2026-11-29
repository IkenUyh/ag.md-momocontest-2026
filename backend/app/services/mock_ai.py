"""Bộ dữ liệu và hàm phân tích giả lập cho chế độ USE_MOCK_AI=true."""

from __future__ import annotations

import copy
import re
from typing import Any

from app.services.masking import dedupe_preserve_order, extract_domain

RISKY_AMOUNT = 5_000_000

POLICE_SCENARIO = {
    "id": "gia-danh-cong-an",
    "name": "Giả danh công an điều tra",
    "confidence": 0.91,
}

INVEST_SCENARIO = {
    "id": "dau-tu-sinh-loi",
    "name": "Lừa đầu tư sinh lời cao",
    "confidence": 0.88,
}

# Câu hỏi 1 lấy từ ai/schemas/examples/transfer_check.question.json
TRANSFER_QUESTIONS: list[dict[str, Any]] = [
    {
        "question_number": 1,
        "question": (
            "Bạn có quen người nhận ngoài đời không, hay chỉ nói chuyện qua mạng hoặc điện thoại?"
        ),
        "suggested_answers": [
            "Người thân, tôi đã gọi điện xác nhận",
            "Chỉ quen qua mạng",
            "Người này tự xưng là công an hoặc nhân viên ngân hàng",
            "Tôi không muốn trả lời",
        ],
    },
    {
        "question_number": 2,
        "question": (
            "Có ai dặn bạn phải chuyển gấp trong hôm nay, hoặc không được kể với ai không?"
        ),
        "suggested_answers": [
            "Có, họ bảo phải chuyển ngay",
            "Có, họ dặn không được kể với ai",
            "Không, tôi tự muốn chuyển",
        ],
    },
]

SAFE_FIRST_ANSWER = TRANSFER_QUESTIONS[0]["suggested_answers"][0]

# Mẫu từ ai/schemas/examples/analyze_evidence.cong-an.json
_IMAGE_MOCK_ANALYSIS: dict[str, Any] = {
    "messages": [
        {
            "sender": "other",
            "text": "Vụ án đang điều tra bí mật. Tuyệt đối không được kể với người nhà, kể cả con cái.",
            "step_index": 3,
            "sent_at": None,
        },
        {
            "sender": "me",
            "text": "Vậy giờ tôi phải làm gì?",
            "step_index": 3,
            "sent_at": None,
        },
        {
            "sender": "other",
            "text": "Bà chuyển 45.000.000đ vào tài khoản tạm giữ 0000 1111 2222 hoặc mở http://bocongan-xacminh.example/khai-bao",
            "step_index": 4,
            "sent_at": None,
        },
    ],
    "entities": {
        "amounts": [45_000_000],
        "accounts": ["0000 1111 2222"],
        "links": ["http://bocongan-xacminh.example/khai-bao"],
        "phones": [],
    },
    "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.91},
    "current_step": {
        "index": 4,
        "total": 5,
        "name": "Yêu cầu cài app, cung cấp thông tin",
    },
    "next_step_prediction": (
        'Kẻ gian sẽ đòi bạn chuyển tiền vào một "tài khoản tạm giữ" để chứng minh trong sạch.'
    ),
    "flagged_sentences": [
        {
            "quote": "Tuyệt đối không được kể với người nhà, kể cả con cái.",
            "tactic": "Cô lập nạn nhân",
            "explanation": "Kẻ gian sợ người nhà phát hiện nên bắt giữ bí mật.",
        }
    ],
    "risk_level": "danger",
    "advice": ["Không cài ứng dụng từ link lạ, không đọc mã OTP cho bất kỳ ai."],
    "verification_question": (
        "Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước đã."
    ),
    "link_checks": [
        {
            "url": "http://bocongan-xacminh.example/khai-bao",
            "verdict": "dangerous",
            "reason": "Tên miền không phải của cơ quan nhà nước (.gov.vn).",
        }
    ],
}

_URL_RE = re.compile(r"https?://[^\s<>\"']+", re.IGNORECASE)
_PHONE_RE = re.compile(r"(?:(?:\+?84[\s.-]?|0)\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4})\b")
_ACCOUNT_RE = re.compile(r"\b\d{4}(?:[\s-]\d{4}){1,3}\b|\b\d{9,16}\b")
_MILLION_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:triệu|tr)\b", re.IGNORECASE)
_VND_RE = re.compile(r"(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|vnd|đồng)?\b", re.IGNORECASE)

_POLICE_KEYWORDS = (
    "công an",
    "cong an",
    "viện kiểm sát",
    "vien kiem sat",
    "lệnh bắt",
    "lenh bat",
    "rửa tiền",
    "rua tien",
    "tạm giữ",
    "tam giu",
    "bí mật",
    "bi mat",
)
_INVEST_KEYWORDS = (
    "đầu tư",
    "dau tu",
    "lãi",
    "lai suat",
    "gói vip",
    "goi vip",
    "phí mở khóa",
    "phi mo khoa",
    "nạp thêm",
    "nap them",
)
_CHECK_KEYWORDS = (
    "chuyển",
    "chuyen",
    "tài khoản",
    "tai khoan",
    "otp",
    "mã xác",
    "ma xac",
    "trúng thưởng",
    "trung thuong",
    "phạt",
    "phat",
    "vay",
    "triệu",
    "http",
    "www.",
)
_DANGEROUS_LINK_TOKENS = (
    "bocongan",
    "congan",
    "xacminh",
    "quatang",
    "thanhtoan",
    "taichinh",
    "nganhang",
    "trungthuong",
    ".example",
)


def _extract_entities(text: str) -> dict[str, list[Any]]:
    links = dedupe_preserve_order(_URL_RE.findall(text))
    phones = dedupe_preserve_order([m.strip() for m in _PHONE_RE.findall(text)])
    phone_digits = {re.sub(r"\D", "", p) for p in phones}

    amounts: list[int] = []
    for match in _MILLION_RE.findall(text):
        num = float(match.replace(",", "."))
        val = int(round(num * 1_000_000))
        if val > 0 and val not in amounts:
            amounts.append(val)
    for match in _VND_RE.findall(text):
        digits = re.sub(r"\D", "", match)
        if digits:
            val = int(digits)
            if val >= 10_000 and val not in amounts:
                amounts.append(val)

    accounts: list[str] = []
    for raw_acc in _ACCOUNT_RE.findall(text):
        digits = re.sub(r"\D", "", raw_acc)
        if digits in phone_digits:
            continue
        if len(digits) >= 8 and raw_acc.strip() not in accounts:
            accounts.append(raw_acc.strip())

    return {
        "amounts": amounts,
        "accounts": accounts,
        "links": links,
        "phones": phones,
    }


def _evaluate_link(url: str) -> dict[str, str]:
    lowered = url.lower()
    domain = extract_domain(url)
    if any(token in lowered for token in _DANGEROUS_LINK_TOKENS):
        return {
            "url": url,
            "verdict": "suspicious",
            "reason": f"Tên miền {domain or url} có dấu hiệu giả mạo hoặc chưa được xác thực.",
        }
    return {
        "url": url,
        "verdict": "unknown",
        "reason": "Chưa có dữ liệu về tên miền này. Đừng nhập mật khẩu hay mã OTP vào trang.",
    }


def analyze_evidence_mock(
    kind: str,
    content: str | None = None,
    image_bytes: bytes | None = None,
) -> dict[str, Any]:
    """Trả về Analysis hợp lệ theo schemas/analyze_evidence.schema.json ở chế độ mock."""
    if kind == "image":
        _ = image_bytes
        return copy.deepcopy(_IMAGE_MOCK_ANALYSIS)

    text = (content or "").strip()
    entities = _extract_entities(text)

    if kind in {"link", "qr"}:
        urls = entities["links"] or [text]
        entities["links"] = dedupe_preserve_order(urls)
        link_checks = [_evaluate_link(u) for u in entities["links"]]
        is_suspicious = any(lc["verdict"] in {"dangerous", "suspicious"} for lc in link_checks)
        risk_level = "danger" if "bocongan" in text.lower() else ("check" if is_suspicious else "check")
        return {
            "messages": [{"sender": "other", "text": text, "step_index": None, "sent_at": None}],
            "entities": entities,
            "scenario": None,
            "current_step": None,
            "next_step_prediction": None,
            "flagged_sentences": [
                {
                    "quote": text[:80],
                    "tactic": "Dẫn dụ qua liên kết lạ" if kind == "link" else "Dẫn dụ qua mã QR lạ",
                    "explanation": "Không đăng nhập, nhập mật khẩu hay chuyển tiền qua liên kết chưa kiểm chứng.",
                }
            ],
            "risk_level": risk_level,
            "advice": [
                "Không bấm vào link lạ và không cài ứng dụng ngoài kho chính thức.",
                "Kiểm tra lại địa chỉ chính thức của tổ chức hoặc ngân hàng trước khi thao tác.",
            ],
            "verification_question": "Trang này có tên miền chính thức trên cổng thông tin của đơn vị không?",
            "link_checks": link_checks,
        }

    lowered = text.lower()
    link_checks = [_evaluate_link(u) for u in entities["links"]]

    if any(kw in lowered for kw in _POLICE_KEYWORDS):
        return {
            "messages": [{"sender": "other", "text": text, "step_index": 3, "sent_at": None}],
            "entities": entities,
            "scenario": copy.deepcopy(POLICE_SCENARIO),
            "current_step": {"index": 3, "total": 5, "name": "Đe dọa, ép giữ bí mật"},
            "next_step_prediction": 'Kẻ gian thường sẽ đòi chuyển tiền vào "tài khoản tạm giữ" để xác minh.',
            "flagged_sentences": [
                {
                    "quote": text[:120],
                    "tactic": "Giả danh cơ quan chức năng hoặc ép giữ bí mật",
                    "explanation": "Cơ quan công an không làm việc qua tin nhắn và không yêu cầu chuyển tiền xác minh.",
                }
            ],
            "risk_level": "danger",
            "advice": [
                "Công an không gửi giấy triệu tập qua mạng và không yêu cầu giữ bí mật với gia đình.",
                "Hãy kể ngay cho người thân hoặc gọi công an phường để kiểm chứng.",
            ],
            "verification_question": "Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước.",
            "link_checks": link_checks,
        }

    if any(kw in lowered for kw in _INVEST_KEYWORDS):
        return {
            "messages": [{"sender": "other", "text": text, "step_index": 2, "sent_at": None}],
            "entities": entities,
            "scenario": copy.deepcopy(INVEST_SCENARIO),
            "current_step": {"index": 2, "total": 5, "name": "Mời vào nhóm đầu tư"},
            "next_step_prediction": "Sau khi nạp khoản đầu, kẻ gian có thể đòi thêm phí mở khóa mới cho rút.",
            "flagged_sentences": [
                {
                    "quote": text[:120],
                    "tactic": "Hứa hẹn lợi nhuận hoặc yêu cầu nộp phí",
                    "explanation": "Các sàn đầu tư uy tín không cam kết lãi bất thường hay bắt nạp thêm để rút tiền.",
                }
            ],
            "risk_level": "danger",
            "advice": [
                "Không nạp thêm tiền để gỡ kẹt hoặc mở khóa tài khoản.",
                "Kiểm tra giấy phép hoạt động tài chính trước khi chuyển tiền.",
            ],
            "verification_question": "Công ty này có mã số doanh nghiệp và giấy phép của Ủy ban Chứng khoán không?",
            "link_checks": link_checks,
        }

    if any(kw in lowered for kw in _CHECK_KEYWORDS) or entities["links"] or entities["accounts"]:
        return {
            "messages": [{"sender": "other", "text": text, "step_index": None, "sent_at": None}],
            "entities": entities,
            "scenario": None,
            "current_step": None,
            "next_step_prediction": None,
            "flagged_sentences": [
                {
                    "quote": text[:80],
                    "tactic": "Nhắc đến tiền hoặc thông tin nhạy cảm",
                    "explanation": "Tin nhắn có dấu hiệu hay gặp trong lừa đảo. Cần thêm bằng chứng để biết rõ hơn.",
                }
            ],
            "risk_level": "check",
            "advice": ["Chưa đủ thông tin để kết luận. Bạn thêm ảnh chụp đoạn chat để AI xem kỹ hơn."],
            "verification_question": "Bạn thử gọi điện thoại trực tiếp qua số cũ để xác nhận với người này.",
            "link_checks": link_checks,
        }

    # Mẫu tin bình thường bám ai/schemas/examples/analyze_evidence.binh-thuong.json
    return {
        "messages": [{"sender": "other", "text": text, "step_index": None, "sent_at": None}],
        "entities": entities,
        "scenario": None,
        "current_step": None,
        "next_step_prediction": None,
        "flagged_sentences": [],
        "risk_level": "safe",
        "advice": [],
        "verification_question": None,
        "link_checks": link_checks,
    }


def transfer_check_mock(
    *,
    amount: int,
    recipient_name: str,
    recipient_account: str,
    note: str,
    case_id: str | None,
    answered_turns: list[tuple[str, str]],
    force_ask: bool = False,
) -> dict[str, Any]:
    """Trả về đầu ra giả lập đúng schema schemas/transfer_check.schema.json."""
    _ = (recipient_name, recipient_account, note)
    asked_count = len(answered_turns)

    if asked_count == 0:
        if not force_ask and amount < RISKY_AMOUNT and case_id is None:
            return {"status": "pass"}
        return {"status": "question", **copy.deepcopy(TRANSFER_QUESTIONS[0])}

    if asked_count == 1:
        first_answer = answered_turns[0][1].strip()
        if first_answer == SAFE_FIRST_ANSWER:
            return {
                "status": "verdict",
                "risk_level": "safe",
                "scenario": None,
                "explanation": (
                    "Bạn đã gọi điện xác nhận trực tiếp với người thân. Chưa thấy dấu hiệu lừa đảo, bạn có thể tự quyết định tiếp tục."
                ),
                "request_screenshot": False,
            }
        return {"status": "question", **copy.deepcopy(TRANSFER_QUESTIONS[1])}

    # Từ câu hỏi thứ 2 trở đi (tối đa 3 câu): trả verdict theo transfer_check.verdict.json
    return {
        "status": "verdict",
        "risk_level": "danger",
        "scenario": {"id": "gia-danh-cong-an", "name": "Giả danh công an điều tra", "confidence": 0.64},
        "explanation": (
            "Bạn chỉ quen người nhận qua mạng và đang bị giục chuyển gấp, dặn giữ bí mật. "
            "Đây là dấu hiệu hay gặp của lừa đảo giả danh. Bạn nên dừng lại, gọi cho người thân trước khi quyết định."
        ),
        "request_screenshot": True,
    }

