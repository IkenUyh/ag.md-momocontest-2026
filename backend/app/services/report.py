"""Hàm draft_report tạo hướng dẫn giờ vàng, đơn tố giác và tóm tắt vận hành cho Checkpoint 3."""

from __future__ import annotations

import asyncio
import json
import logging
import time
import urllib.error
from typing import Any

from app import config
from app.config import ensure_repo_root_in_path
from app.models import CaseModel, EvidenceModel
from app.schemas import GoldenHourStep, ReportResponse
from app.services.masking import dedupe_preserve_order
from app.services.metrics import ai_metrics
from app.time_utils import parse_iso_vn

ensure_repo_root_in_path()

REPORT_AI_TIMEOUT_SECONDS = 25.0
logger = logging.getLogger("backend.report")

_APP_RISK_SCENARIOS = {
    "gia-danh-cong-an",
    "viec-nhe-luong-cao",
    "hoan-tien-don-hang-ao",
    "trung-thuong",
}


def _format_vnd(amount: int | None) -> str:
    if amount is None:
        return "[Số tiền đã chuyển]"
    return f"{amount:,}".replace(",", ".") + "đ"


_CHANNEL_LABELS = {
    "zalo": "Zalo",
    "messenger": "Messenger",
    "sms": "tin nhắn SMS",
    "call": "cuộc gọi điện thoại",
    "other": "kênh khác",
}


def _channel_label(channel: str) -> str:
    return _CHANNEL_LABELS.get(channel, channel)


def _format_dt_vn(value: str | None) -> str | None:
    """Đổi ISO 8601 thành "20:00 ngày 25/11/2026". Chuỗi không đọc được thì trả nguyên."""
    if not value:
        return None
    try:
        dt = parse_iso_vn(value.strip())
    except ValueError:
        return value.strip()
    return dt.strftime("%H:%M ngày %d/%m/%Y")


def _plain_quote(text: str) -> str:
    """Ngoặc vuông trong đơn dành cho chỗ người dùng tự điền, nên đổi ngoặc vuông trong lời trích sang ngoặc tròn."""
    return text.replace("[", "(").replace("]", ")")


def _transferred_text(transferred_at: str | None) -> str:
    formatted = _format_dt_vn(transferred_at) if isinstance(transferred_at, str) else None
    return formatted or "[Thời điểm chuyển tiền]"


def _merge_accounts(data: dict[str, Any], extra_accounts: list[str] | None) -> None:
    """Thêm số tài khoản người nhận từ giao dịch, bỏ số trùng (không tính dấu cách)."""
    seen = {"".join(a.split()) for a in data["accounts"]}
    for acc in extra_accounts or []:
        key = "".join(str(acc).split())
        if key and key not in seen:
            seen.add(key)
            data["accounts"].append(str(acc).strip())


def _loads_json(raw: str | None, default: Any = None) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except ValueError:
        return default


def _normalize_case_data(
    case_data: CaseModel | dict[str, Any],
    evidences: list[EvidenceModel] | None = None,
) -> dict[str, Any]:
    """Chuẩn hóa dữ liệu hồ sơ từ CaseModel hoặc dict JSON theo hợp đồng API."""
    if isinstance(case_data, dict):
        analysis = case_data.get("analysis") or {}
        entities = analysis.get("entities") or {}
        raw_evidences = list(case_data.get("evidence") or [])
        timeline = list(case_data.get("timeline") or [])
        if not timeline:
            for msg in analysis.get("messages") or []:
                timeline.append(msg)
            for ev in raw_evidences:
                ev_analysis = ev.get("analysis") or {}
                for msg in ev_analysis.get("messages") or []:
                    timeline.append(msg)

        flagged = list(analysis.get("flagged_sentences") or [])
        for ev in raw_evidences:
            flagged.extend((ev.get("analysis") or {}).get("flagged_sentences") or [])

        link_checks = list(analysis.get("link_checks") or [])
        for ev in raw_evidences:
            link_checks.extend((ev.get("analysis") or {}).get("link_checks") or [])

        amounts = [
            int(a)
            for a in (entities.get("amounts") or [])
            if isinstance(a, int) and not isinstance(a, bool) and a > 0
        ]
        max_amount = case_data.get("max_amount")
        if max_amount is None and amounts:
            max_amount = max(amounts)

        evidence_count = case_data.get("evidence_count")
        if evidence_count is None:
            evidence_count = len(raw_evidences) if raw_evidences else len(evidences or [])

        return {
            "id": str(case_data.get("id") or "case"),
            "title": str(case_data.get("title") or "Hồ sơ nghi vấn"),
            "channel": str(case_data.get("channel") or "other"),
            "risk_level": str(case_data.get("risk_level") or analysis.get("risk_level") or "safe"),
            "scenario": case_data.get("scenario") or analysis.get("scenario"),
            "current_step": case_data.get("current_step") or analysis.get("current_step"),
            "accounts": dedupe_preserve_order([str(x) for x in (entities.get("accounts") or []) if x]),
            "phones": dedupe_preserve_order([str(x) for x in (entities.get("phones") or []) if x]),
            "links": dedupe_preserve_order([str(x) for x in (entities.get("links") or []) if x]),
            "amounts": amounts,
            "max_amount": max_amount,
            "timeline": timeline,
            "flagged_sentences": flagged,
            "link_checks": link_checks,
            "evidence_count": int(evidence_count),
        }

    # CaseModel từ SQLAlchemy
    scenario = _loads_json(case_data.scenario_json, None)
    step = _loads_json(case_data.current_step_json, None)
    analysis = _loads_json(case_data.analysis_json, {}) or {}
    entities = analysis.get("entities") or {}

    ev_list = list(evidences) if evidences is not None else []
    timeline: list[dict[str, Any]] = []
    flagged: list[dict[str, Any]] = list(analysis.get("flagged_sentences") or [])
    link_checks: list[dict[str, Any]] = list(analysis.get("link_checks") or [])

    if ev_list:
        for ev in ev_list:
            ev_data = _loads_json(ev.analysis_json, {}) or {}
            timeline.extend(ev_data.get("messages") or [])
            flagged.extend(ev_data.get("flagged_sentences") or [])
            link_checks.extend(ev_data.get("link_checks") or [])
    else:
        timeline = list(analysis.get("messages") or [])

    amounts = [
        int(a)
        for a in (entities.get("amounts") or [])
        if isinstance(a, int) and not isinstance(a, bool) and a > 0
    ]
    max_amount = case_data.max_amount
    if max_amount is None and amounts:
        max_amount = max(amounts)

    return {
        "id": case_data.id,
        "title": case_data.title,
        "channel": case_data.channel,
        "risk_level": case_data.risk_level,
        "scenario": scenario or analysis.get("scenario"),
        "current_step": step or analysis.get("current_step"),
        "accounts": dedupe_preserve_order([str(x) for x in (entities.get("accounts") or []) if x]),
        "phones": dedupe_preserve_order([str(x) for x in (entities.get("phones") or []) if x]),
        "links": dedupe_preserve_order([str(x) for x in (entities.get("links") or []) if x]),
        "amounts": amounts,
        "max_amount": max_amount,
        "timeline": timeline,
        "flagged_sentences": flagged,
        "link_checks": link_checks,
        "evidence_count": len(ev_list),
    }


def _build_golden_hour_steps(
    scenario_id: str | None,
    *,
    amount_text: str,
    transferred_text: str,
    primary_account: str,
    has_apk_or_dangerous_link: bool,
) -> list[GoldenHourStep]:
    """Tạo danh sách hành động giờ vàng theo thứ tự ưu tiên, chỉ hướng tới kênh chính thức."""
    call_wallet = GoldenHourStep(
        order=1,
        title="Gọi ngay tổng đài ví để tra soát giao dịch",
        detail=(
            f"Báo số tiền {amount_text}, giờ chuyển {transferred_text} và tài khoản nhận {primary_account} "
            "để ví hỗ trợ tra soát, tạm khóa nếu còn kịp."
        ),
        contact="Tổng đài ví (giả lập): 1900 0000",
    )
    call_bank = GoldenHourStep(
        order=0,
        title="Gọi ngân hàng của tài khoản nhận",
        detail=(
            f"Đề nghị hỗ trợ tra soát đối với tài khoản {primary_account}. "
            "Chỉ gọi đúng số tổng đài in mặt sau thẻ hoặc trên trang web chính thức của ngân hàng."
        ),
    )
    remove_malware = GoldenHourStep(
        order=0,
        title="Ngắt mạng, gỡ ứng dụng lạ và đổi mật khẩu",
        detail=(
            "Nếu đã bấm link hoặc cài tệp lạ, hãy tắt Wi-Fi và dữ liệu di động ngay, gỡ ứng dụng lạ, "
            "rồi đổi mật khẩu ví và ngân hàng trên thiết bị an toàn."
        ),
    )
    report_police = GoldenHourStep(
        order=0,
        title="Trình báo công an nơi gần nhất",
        detail=(
            "Mang theo đơn tố giác soạn sẵn bên dưới, CCCD và điện thoại còn giữ nguyên tin nhắn, biên lai. "
            "Không xóa cuộc trò chuyện với đối tượng."
        ),
        contact="Công an phường, xã nơi bạn ở. Khẩn cấp gọi 113.",
    )
    notify_family = GoldenHourStep(
        order=0,
        title="Báo cho người thân",
        detail="Gửi link tóm tắt bên dưới để người nhà nắm tình hình và hỗ trợ bạn kịp thời.",
    )
    avoid_second_scam = GoldenHourStep(
        order=0,
        title="Cảnh giác bị lừa lần hai",
        detail=(
            "Không chuyển thêm tiền cho bất kỳ ai hay trang mạng nào hứa thu hồi tiền giúp. "
            "Chỉ làm việc trực tiếp qua ví, ngân hàng và cơ quan công an."
        ),
    )

    if scenario_id in _APP_RISK_SCENARIOS or has_apk_or_dangerous_link:
        ordered = [
            call_wallet,
            remove_malware,
            call_bank,
            report_police,
            notify_family,
            avoid_second_scam,
        ]
    elif scenario_id == "muon-tien-nguoi-quen":
        notify_acquaintance = GoldenHourStep(
            order=0,
            title="Gọi số cũ báo ngay cho người quen bị chiếm tài khoản",
            detail=(
                "Gọi trực tiếp số điện thoại cũ của người quen để họ biết tài khoản mạng xã hội đã bị chiếm "
                "và kịp cảnh báo cho người khác."
            ),
        )
        ordered = [
            call_wallet,
            notify_acquaintance,
            call_bank,
            report_police,
            notify_family,
            avoid_second_scam,
        ]
    elif scenario_id in {"tinh-cam-qua-mang", "dau-tu-sinh-loi"}:
        stop_more_money = GoldenHourStep(
            order=1,
            title="Dừng chuyển thêm tiền và gọi tổng đài ví tra soát",
            detail=(
                f"Không nộp thêm phí mở khóa hay thuế. Gọi tổng đài ví báo số tiền {amount_text}, "
                f"lúc {transferred_text} tới tài khoản {primary_account}."
            ),
            contact="Tổng đài ví (giả lập): 1900 0000",
        )
        ordered = [
            stop_more_money,
            call_bank,
            remove_malware,
            report_police,
            notify_family,
            avoid_second_scam,
        ]
    elif scenario_id == "tong-tien-hinh-anh-nhay-cam":
        stop_paying = GoldenHourStep(
            order=1,
            title="Dừng chuyển tiền, chặn liên lạc với kẻ đe dọa",
            detail=(
                "Trả thêm tiền không làm kẻ gian xóa ảnh mà chỉ khiến chúng đòi tiếp. "
                "Chụp lại toàn bộ tin nhắn, ảnh đe dọa và số tài khoản trước khi chặn."
            ),
        )
        lock_profile = GoldenHourStep(
            order=0,
            title="Khóa trang cá nhân và báo gỡ nội dung",
            detail=(
                "Chuyển mạng xã hội sang chế độ riêng tư, ẩn danh sách bạn bè. "
                "Nếu ảnh đã bị đăng, báo cáo bài đăng với nền tảng để gỡ."
            ),
        )
        ordered = [
            stop_paying,
            report_police,
            call_wallet,
            lock_profile,
            notify_family,
            avoid_second_scam,
        ]
    elif scenario_id == "bat-coc-online":
        find_child = GoldenHourStep(
            order=1,
            title="Gọi 113 và tìm người thân qua nhiều kênh",
            detail=(
                "Báo công an ngay để được hỗ trợ định vị. Cùng lúc gọi nhà trường, bạn bè, "
                "chủ nhà trọ của người thân. Không chuyển thêm tiền chuộc."
            ),
            contact="Khẩn cấp gọi 113.",
        )
        ordered = [
            find_child,
            call_wallet,
            call_bank,
            report_police,
            notify_family,
            avoid_second_scam,
        ]
    elif scenario_id == "dat-hang-nho-ung-tien":
        warn_introducer = GoldenHourStep(
            order=0,
            title="Báo người thân đã giới thiệu khách",
            detail=(
                "Gọi số điện thoại thường cho người đã giới thiệu để họ biết mình đang quen kẻ gian, "
                "tránh giới thiệu thêm người khác. Không giao hàng khi tiền chưa về tài khoản."
            ),
        )
        ordered = [
            call_wallet,
            call_bank,
            warn_introducer,
            report_police,
            notify_family,
            avoid_second_scam,
        ]
    else:
        ordered = [
            call_wallet,
            call_bank,
            remove_malware,
            report_police,
            notify_family,
            avoid_second_scam,
        ]

    return [
        step.model_copy(update={"order": idx})
        for idx, step in enumerate(ordered, start=1)
    ]


def _build_fixed_narrative(
    data: dict[str, Any],
    *,
    amount_text: str,
    transferred_text: str,
) -> str:
    """Ghép đoạn diễn biến sự việc cố định từ dòng thời gian và câu đáng ngờ của hồ sơ."""
    scenario = data.get("scenario")
    scenario_name = scenario["name"] if scenario else "chưa xác định rõ kịch bản"
    lines: list[str] = [
        f"Qua {_channel_label(data['channel'])}, đối tượng trong hồ sơ \"{data['title']}\" có dấu hiệu lừa đảo ({scenario_name})."
    ]

    timeline_lines: list[str] = []
    for msg in (data.get("timeline") or [])[:8]:
        text = _plain_quote(" ".join(str(msg.get("text") or "").split()))
        if not text:
            continue
        sender_label = "Tôi" if msg.get("sender") == "me" else "Đối tượng"
        sent_at = _format_dt_vn(msg.get("sent_at"))
        prefix = f"({sent_at}) {sender_label}" if sent_at else sender_label
        timeline_lines.append(f"- {prefix}: {text[:180]}")

    if timeline_lines:
        lines.append("Tóm tắt diễn biến trao đổi ghi nhận được:")
        lines.extend(timeline_lines)

    quotes = dedupe_preserve_order(
        [str(item.get("quote") or "").strip() for item in (data.get("flagged_sentences") or []) if item.get("quote")]
    )
    if quotes:
        lines.append("Một số câu dụ dỗ hoặc đe dọa trích từ tin nhắn:")
        for q in quotes[:4]:
            lines.append(f"- \"{_plain_quote(q[:180])}\"")

    lines.append(
        f"Đến thời điểm {transferred_text}, số tiền liên quan được ghi nhận là {amount_text}."
    )
    return "\n".join(lines)


def _build_complaint_text(
    data: dict[str, Any],
    *,
    narrative: str,
    amount_text: str,
    transferred_text: str,
) -> str:
    scenario = data.get("scenario")
    scenario_name = scenario["name"] if scenario else "chưa xác định"

    accounts_text = ", ".join(data["accounts"]) if data["accounts"] else "[Chưa có thông tin]"
    phones_text = ", ".join(data["phones"]) if data["phones"] else "[Chưa có thông tin]"
    links_text = ", ".join(data["links"]) if data["links"] else "[Chưa có thông tin]"

    lines = [
        "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
        "Độc lập - Tự do - Hạnh phúc",
        "",
        "ĐƠN TỐ GIÁC TỘI PHẠM",
        "",
        "Kính gửi: Công an [Công an phường/xã nơi cư trú]",
        "",
        "Tôi tên là: [Họ và tên]",
        "Sinh ngày: [Ngày sinh]",
        "Số CCCD: [Số CCCD]",
        "Địa chỉ thường trú: [Địa chỉ]",
        "Số điện thoại liên hệ: [Số điện thoại]",
        "",
        f'Tôi làm đơn này tố giác hành vi có dấu hiệu lừa đảo chiếm đoạt tài sản (kịch bản nghi vấn: "{scenario_name}"), với thông tin như sau:',
        f"- Kênh liên lạc: {_channel_label(data['channel'])}",
        f"- Tên hiển thị hoặc hồ sơ đối tượng: \"{data['title']}\"",
        f"- Số tiền đã chuyển: {amount_text}",
        f"- Thời điểm chuyển tiền: {transferred_text}",
        f"- Tài khoản nhận tiền: {accounts_text}",
        f"- Số điện thoại liên quan: {phones_text}",
        f"- Đường link liên quan: {links_text}",
        "",
        "Nội dung diễn biến sự việc:",
        narrative,
        "",
        "Tài liệu kèm theo: Ảnh chụp màn hình tin nhắn, lịch sử giao dịch và biên lai chuyển tiền (lưu tại thiết bị cá nhân).",
        "Đề nghị Quý cơ quan xem xét, xác minh và xử lý theo quy định của pháp luật.",
        "Tôi xin cam đoan những lời khai trên là đúng sự thật và chịu trách nhiệm trước pháp luật.",
        "",
        "[Địa điểm], ngày [ngày] tháng [tháng] năm [năm]",
        "Người làm đơn",
        "(Ký và ghi rõ họ tên)",
    ]
    return "\n".join(lines)


def _build_ops_summary(data: dict[str, Any], amount_text: str) -> str:
    scenario = data.get("scenario")
    step = data.get("current_step")
    scenario_name = scenario["name"] if scenario else "chưa xác định"
    step_str = f"{step['index']}/{step['total']}" if step else "?/?"
    primary_account = data["accounts"][0] if data["accounts"] else "chưa rõ"
    return (
        f"Hồ sơ {data['id']}, kịch bản {scenario_name}, bước {step_str}. "
        f"Tài khoản nhận {primary_account}. Số tiền {amount_text}. "
        f"{data['evidence_count']} bằng chứng."
    )


def _refine_narrative_with_ai(
    data: dict[str, Any],
    *,
    amount_text: str,
    transferred_text: str,
    timeout_seconds: float = REPORT_AI_TIMEOUT_SECONDS,
) -> tuple[tuple[str, str] | None, str | None]:
    """Gọi ai.llm.chat tối đa một lần để viết mạch lạc diễn biến đơn và ops_summary; lỗi trả (None, lý_do)."""
    model_name = (config.settings.llm_model or "").strip()
    if not model_name.startswith("bedrock:") and (
        not config.settings.llm_api_key or not config.settings.llm_base_url
    ):
        return None, "MissingConfig"

    context_payload = {
        "case_id": data["id"],
        "channel": data["channel"],
        "scenario": (data.get("scenario") or {}).get("name"),
        "current_step": data.get("current_step"),
        "amount": amount_text,
        "transferred_at": transferred_text,
        "accounts": data["accounts"],
        "phones": data["phones"],
        "links": data["links"],
        "timeline": [
            {
                "sender": m.get("sender"),
                "sent_at": m.get("sent_at"),
                "text": str(m.get("text") or "")[:200],
            }
            for m in (data.get("timeline") or [])[:8]
        ],
        "flagged_quotes": [str(f.get("quote") or "")[:180] for f in (data.get("flagged_sentences") or [])[:4]],
    }
    prompt = "\n\n".join(
        [
            "Bạn là trợ lý hỗ trợ nạn nhân lừa đảo tại Việt Nam soạn đoạn trình bày sự việc nộp công an.",
            "Chỉ trả về một JSON đúng dạng {\"narrative\": \"...\", \"ops_summary\": \"...\"}, không thêm chữ nào khác.",
            "Quy tắc: viết tiếng Việt bình tĩnh, khách quan, mạch lạc; chỉ dùng sự kiện có trong dữ liệu bên dưới; "
            "không bịa thêm tên, số tài khoản, số điện thoại; không thu tiền và không hứa lấy lại được tiền.",
            "Dữ liệu hồ sơ:\n" + json.dumps(context_payload, ensure_ascii=False),
        ]
    )

    try:
        from ai.llm import chat as llm_chat  # type: ignore[import-not-found]

        raw, _usage, _secs = llm_chat(
            prompt,
            image_bytes=None,
            model=model_name or None,
            timeout=timeout_seconds,
        )
        parsed = json.loads(raw[raw.index("{") : raw.rindex("}") + 1])
        narrative = str(parsed.get("narrative") or "").strip()
        ops_summary = str(parsed.get("ops_summary") or "").strip()
        if not narrative or not ops_summary:
            return None, "EmptyAIOutput"
        return (narrative, ops_summary), None
    except TimeoutError:
        return None, "TimeoutError"
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            return None, "TimeoutError"
        return None, type(exc).__name__
    except Exception as exc:  # noqa: BLE001
        if type(exc).__name__ == "AITimeout":
            return None, "AITimeout"
        return None, type(exc).__name__


def _assemble_report(
    data: dict[str, Any],
    *,
    lost_amount: int | None,
    transferred_at: str | None,
    ai_pair: tuple[str, str] | None,
    fallback: bool = False,
) -> ReportResponse:
    amount = lost_amount if lost_amount is not None else data.get("max_amount")
    amount_text = _format_vnd(amount)
    transferred_text = _transferred_text(transferred_at)
    primary_account = data["accounts"][0] if data["accounts"] else "[số tài khoản nhận]"

    scenario = data.get("scenario")
    scenario_id = scenario.get("id") if isinstance(scenario, dict) else None
    has_apk_or_dangerous = any(".apk" in u.lower() for u in data["links"]) or any(
        lc.get("verdict") == "dangerous" for lc in data["link_checks"]
    )

    steps = _build_golden_hour_steps(
        scenario_id,
        amount_text=amount_text,
        transferred_text=transferred_text,
        primary_account=primary_account,
        has_apk_or_dangerous_link=has_apk_or_dangerous,
    )

    if ai_pair is not None:
        narrative, ops_summary = ai_pair
    else:
        narrative = _build_fixed_narrative(
            data,
            amount_text=amount_text,
            transferred_text=transferred_text,
        )
        ops_summary = _build_ops_summary(data, amount_text)

    complaint_text = _build_complaint_text(
        data,
        narrative=narrative,
        amount_text=amount_text,
        transferred_text=transferred_text,
    )
    return ReportResponse(
        golden_hour_steps=steps,
        complaint_text=complaint_text,
        ops_summary=ops_summary,
        fallback=fallback,
    )


def draft_report(
    case_data: CaseModel | dict[str, Any],
    lost_amount: int | None = None,
    transferred_at: str | None = None,
    *,
    evidences: list[EvidenceModel] | None = None,
    extra_accounts: list[str] | None = None,
    use_ai: bool | None = None,
) -> ReportResponse:
    """Soạn hướng dẫn giờ vàng, đơn tố giác và tóm tắt vận hành (chỉ hướng tới kênh chính thức)."""
    data = _normalize_case_data(case_data, evidences=evidences)
    _merge_accounts(data, extra_accounts)
    amount = lost_amount if lost_amount is not None else data.get("max_amount")
    amount_text = _format_vnd(amount)
    transferred_text = _transferred_text(transferred_at)

    total_started = time.monotonic()
    should_use_ai = (not config.settings.use_mock_ai) if use_ai is None else use_ai
    ai_pair: tuple[str, str] | None = None
    fallback_used = False
    if should_use_ai:
        started = time.monotonic()
        ai_pair, reason = _refine_narrative_with_ai(
            data,
            amount_text=amount_text,
            transferred_text=transferred_text,
        )
        duration_ms = (time.monotonic() - started) * 1000.0
        if ai_pair is None:
            fallback_used = True
            logger.warning(
                "fallback checkpoint=cp3 type=template reason=%s secs=%.2f",
                reason or "Unknown",
                time.monotonic() - started,
            )
            status = "timeout" if reason in {"TimeoutError", "AITimeout"} else "error"
            ai_metrics.record(
                checkpoint="cp3",
                source="fallback",
                status=status,
                duration_ms=duration_ms,
            )
        else:
            ai_metrics.record(
                checkpoint="cp3",
                source="primary",
                status="ok",
                duration_ms=duration_ms,
            )

    response = _assemble_report(
        data,
        lost_amount=lost_amount,
        transferred_at=transferred_at,
        ai_pair=ai_pair,
        fallback=fallback_used,
    )
    if not should_use_ai and config.settings.use_mock_ai and use_ai is None:
        ai_metrics.record(
            checkpoint="cp3",
            source="mock",
            status="ok",
            duration_ms=(time.monotonic() - total_started) * 1000.0,
        )
    return response


async def draft_report_async(
    case_data: CaseModel | dict[str, Any],
    lost_amount: int | None = None,
    transferred_at: str | None = None,
    *,
    evidences: list[EvidenceModel] | None = None,
    extra_accounts: list[str] | None = None,
    use_ai: bool | None = None,
    timeout_seconds: float = REPORT_AI_TIMEOUT_SECONDS,
) -> ReportResponse:
    """Phiên bản bất đồng bộ của draft_report, tự rơi về mẫu cố định nếu AI lỗi hoặc quá 25 giây."""
    total_started = time.monotonic()
    data = _normalize_case_data(case_data, evidences=evidences)
    _merge_accounts(data, extra_accounts)
    amount = lost_amount if lost_amount is not None else data.get("max_amount")
    amount_text = _format_vnd(amount)
    transferred_text = _transferred_text(transferred_at)

    should_use_ai = (not config.settings.use_mock_ai) if use_ai is None else use_ai
    ai_pair: tuple[str, str] | None = None
    fallback_used = False
    if should_use_ai:
        started = time.monotonic()
        reason: str | None = None
        try:
            ai_pair, reason = await asyncio.wait_for(
                asyncio.to_thread(
                    _refine_narrative_with_ai,
                    data,
                    amount_text=amount_text,
                    transferred_text=transferred_text,
                    timeout_seconds=timeout_seconds,
                ),
                timeout=timeout_seconds,
            )
        except (asyncio.TimeoutError, TimeoutError) as exc:
            reason = type(exc).__name__
            ai_pair = None
        duration_ms = (time.monotonic() - started) * 1000.0
        if ai_pair is None:
            fallback_used = True
            logger.warning(
                "fallback checkpoint=cp3 type=template reason=%s secs=%.2f",
                reason or "Unknown",
                time.monotonic() - started,
            )
            status = "timeout" if reason in {"TimeoutError", "AITimeout"} else "error"
            ai_metrics.record(
                checkpoint="cp3",
                source="fallback",
                status=status,
                duration_ms=duration_ms,
            )
        else:
            ai_metrics.record(
                checkpoint="cp3",
                source="primary",
                status="ok",
                duration_ms=duration_ms,
            )

    response = _assemble_report(
        data,
        lost_amount=lost_amount,
        transferred_at=transferred_at,
        ai_pair=ai_pair,
        fallback=fallback_used,
    )
    if not should_use_ai and config.settings.use_mock_ai and use_ai is None:
        ai_metrics.record(
            checkpoint="cp3",
            source="mock",
            status="ok",
            duration_ms=(time.monotonic() - total_started) * 1000.0,
        )
    return response

