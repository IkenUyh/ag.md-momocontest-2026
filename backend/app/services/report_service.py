"""Hàm draft_report tạo hướng dẫn giờ vàng, đơn tố giác và tóm tắt vận hành."""

from __future__ import annotations

import json

from app.models import CaseModel, EvidenceModel
from app.schemas import GoldenHourStep, ReportResponse


def _format_vnd(amount: int | None) -> str:
    if amount is None:
        return "[số tiền]"
    return f"{amount:,}".replace(",", ".") + "đ"


def draft_report(
    case: CaseModel,
    evidences: list[EvidenceModel],
    *,
    lost_amount: int | None = None,
    transferred_at: str | None = None,
) -> ReportResponse:
    """Soạn hướng dẫn giờ vàng và đơn tố giác từ dữ liệu hồ sơ (chỉ hướng tới kênh chính thức)."""
    scenario = json.loads(case.scenario_json) if case.scenario_json else None
    step = json.loads(case.current_step_json) if case.current_step_json else None
    analysis = json.loads(case.analysis_json) if case.analysis_json else {}
    entities = analysis.get("entities") or {}

    accounts = entities.get("accounts") or []
    account = accounts[0] if accounts else "[số tài khoản nhận]"
    amounts = entities.get("amounts") or []
    amount = lost_amount if lost_amount is not None else (case.max_amount or (amounts[-1] if amounts else None))
    amount_text = _format_vnd(amount)
    transferred_text = transferred_at or "[ngày giờ chuyển]"
    scenario_name = scenario["name"] if scenario else "chưa xác định"
    step_str = f"{step['index']}/{step['total']}" if step else "?/?"

    timeline_snippets: list[str] = []
    for msg in (analysis.get("messages") or [])[:4]:
        text = str(msg.get("text", "")).strip()
        if text:
            timeline_snippets.append(f"- {text[:120]}")
    summary_body = "\n".join(timeline_snippets) if timeline_snippets else "[tóm tắt diễn biến từ bằng chứng đã lưu]"

    steps = [
        GoldenHourStep(
            order=1,
            title="Gọi ngay tổng đài ví để tra soát giao dịch",
            detail=(
                f"Báo số tiền {amount_text}, giờ chuyển {transferred_text} và tài khoản nhận "
                "để ví hỗ trợ tra soát, tạm khóa nếu còn kịp."
            ),
            contact="Tổng đài ví (giả lập): 1900 0000",
        ),
        GoldenHourStep(
            order=2,
            title="Gọi ngân hàng của tài khoản nhận",
            detail=(
                f"Đề nghị hỗ trợ tra soát đối với tài khoản {account}. "
                "Gọi đúng số tổng đài in ở mặt sau thẻ hoặc trang web chính thức của ngân hàng."
            ),
        ),
        GoldenHourStep(
            order=3,
            title="Gỡ ứng dụng lạ, đổi mật khẩu",
            detail=(
                "Nếu đã cài ứng dụng theo link của người lạ, hãy ngắt mạng, gỡ ứng dụng, "
                "rồi đổi mật khẩu ví và ngân hàng trên thiết bị an toàn."
            ),
        ),
        GoldenHourStep(
            order=4,
            title="Trình báo công an nơi gần nhất",
            detail=(
                "Mang theo đơn tố giác soạn sẵn bên dưới, giấy tờ tùy thân và điện thoại còn giữ tin nhắn. "
                "Không xóa cuộc trò chuyện với đối tượng."
            ),
            contact="Công an phường, xã nơi bạn ở. Khẩn cấp gọi 113.",
        ),
        GoldenHourStep(
            order=5,
            title="Báo cho người thân",
            detail="Gửi link tóm tắt để người nhà biết tình hình và tránh bị đối tượng liên lạc tiếp.",
        ),
        GoldenHourStep(
            order=6,
            title="Cảnh giác bị lừa lần hai",
            detail=(
                "Không tin bất kỳ cá nhân hay trang mạng nào hứa lấy lại tiền giúp nếu yêu cầu đóng phí trước. "
                "Chỉ làm việc trực tiếp với ví, ngân hàng và cơ quan công an."
            ),
        ),
    ]

    complaint_lines = [
        "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
        "Độc lập - Tự do - Hạnh phúc",
        "",
        "ĐƠN TỐ GIÁC TỘI PHẠM",
        "",
        "Kính gửi: Công an [phường/xã] [tên địa phương]",
        "",
        "Tôi tên là: [Họ và tên]",
        "Sinh ngày: [ngày/tháng/năm]",
        "Số CCCD: [số căn cước]",
        "Địa chỉ: [địa chỉ thường trú]",
        "Số điện thoại: [số điện thoại]",
        "",
        f'Tôi làm đơn này tố giác hành vi có dấu hiệu lừa đảo chiếm đoạt tài sản theo kịch bản "{scenario_name}", cụ thể:',
        "",
        f"Kênh liên lạc: {case.channel}. Đối tượng liên lạc trong hồ sơ: \"{case.title}\".",
        f"Số tiền bị chiếm đoạt: {amount_text}.",
        f"Tài khoản nhận tiền: {account}.",
        f"Thời điểm chuyển tiền: {transferred_text}.",
        "",
        "Diễn biến chính:",
        summary_body,
        "",
        "Tôi gửi kèm ảnh chụp tin nhắn và biên lai chuyển tiền. Đề nghị cơ quan công an xác minh, ngăn chặn và xử lý theo quy định của pháp luật.",
        "",
        "Tôi cam đoan những nội dung trên là đúng sự thật.",
        "",
        "[Địa điểm], ngày [ngày] tháng [tháng] năm [năm]",
        "Người làm đơn",
        "(Ký, ghi rõ họ tên)",
    ]

    ops_summary = (
        f"Hồ sơ {case.id}, kịch bản {scenario_name}, bước {step_str}. "
        f"Tài khoản nhận {account}. Số tiền {amount_text}. {len(evidences)} bằng chứng."
    )

    return ReportResponse(
        golden_hour_steps=steps,
        complaint_text="\n".join(complaint_lines),
        ops_summary=ops_summary,
    )

