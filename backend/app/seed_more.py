"""Hồ sơ mẫu cho các kịch bản chưa có trong seed.py, mỗi kịch bản một hồ sơ.

Tên kịch bản, tên bước và câu dự đoán đọc thẳng từ ai/scenarios để luôn khớp thư viện.
Tên người, số điện thoại (0900 000 2xx), số tài khoản (0000 3xxx xxxx) và tên miền (.example)
đều giả, và không trùng với hồ sơ mẫu khác để trang vận hành không gộp nhầm thành cụm.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

_SCENARIO_DIR = Path(__file__).resolve().parents[2] / "ai" / "scenarios"


def _library(scenario_id: str) -> dict[str, Any]:
    return json.loads((_SCENARIO_DIR / f"{scenario_id}.json").read_text(encoding="utf-8"))


def _msg(sender: str, text: str, step: int | None) -> dict[str, Any]:
    return {"sender": sender, "text": text, "step_index": step, "sent_at": None}


def _demo(
    *,
    case_id: str,
    title: str,
    channel: str,
    kind: str,
    created_at: str,
    scenario_id: str,
    confidence: float,
    step: int,
    messages: list[dict[str, Any]],
    flagged: list[tuple[str, str, str]],
    advice: list[str],
    verification_question: str,
    entities: dict[str, list[Any]] | None = None,
    prediction: str,
    link_checks: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Một hồ sơ mẫu một bằng chứng. prediction viết riêng, gọi người dùng là "bạn"
    (tests/test_seed_steps.py), vì câu mẫu thư viện là lời kẻ gian nói với một nạn nhân cụ thể."""
    lib = _library(scenario_id)
    steps = lib["steps"]
    analysis = {
        "messages": messages,
        "entities": {"amounts": [], "accounts": [], "links": [], "phones": [], **(entities or {})},
        "scenario": {"id": scenario_id, "name": lib["name"], "confidence": confidence},
        "current_step": {"index": step, "total": len(steps), "name": steps[step - 1]["name"]},
        "next_step_prediction": prediction,
        "flagged_sentences": [{"quote": q, "tactic": t, "explanation": e} for q, t, e in flagged],
        "risk_level": "danger",
        "advice": advice,
        "verification_question": verification_question,
        "link_checks": link_checks or [],
    }
    first_other = next(m["text"] for m in messages if m["sender"] == "other")
    return {
        "id": case_id,
        "title": title,
        "channel": channel,
        "created_at": created_at,
        "updated_at": created_at,
        "evidences": [
            {
                "id": f"ev-{case_id.removeprefix('demo-')}-1",
                "kind": kind,
                "created_at": created_at,
                # Bằng chứng ảnh: preview là đường dẫn ảnh, hồ sơ mẫu không lưu ảnh nên để trống
                "preview": None if kind == "image" else first_other[:60] + ("…" if len(first_other) > 60 else ""),
                "image_stored": False,
                "analysis": analysis,
            }
        ],
    }


def more_demo_specs() -> list[dict[str, Any]]:
    o, m = "other", "me"
    return [
        _demo(
            case_id="demo-tinh-cam",
            prediction="Người này sẽ báo kiện quà bị giữ ở hải quan và đòi bạn đóng phí thông quan mới nhận được.",
            title="Kỹ sư làm quen trên Facebook",
            channel="messenger",
            kind="text",
            created_at="2026-11-18T21:15:00+07:00",
            scenario_id="tinh-cam-qua-mang",
            confidence=0.88,
            step=3,
            messages=[
                _msg(o, "Chào em, anh là Kevin Giả, kỹ sư dầu khí đang làm việc ở nước ngoài. Thấy em hiền nên anh muốn làm quen.", 1),
                _msg(o, "Anh nhớ em lắm, cuối năm anh về Việt Nam ra mắt gia đình em nhé.", 2),
                _msg(m, "Anh nói thật không đó?", None),
                _msg(o, "Anh vừa gửi em kiện quà gồm đồng hồ, nước hoa và 15.000 USD, em xem mã vận đơn ở http://quatang-quocte.example/don nhé.", 3),
            ],
            entities={"links": ["http://quatang-quocte.example/don"]},
            link_checks=[{
                "url": "http://quatang-quocte.example/don",
                "verdict": "dangerous",
                "reason": "Trang tra vận đơn lạ do người mới quen gửi, thường dùng để báo phí hải quan giả.",
            }],
            flagged=[
                ("Anh nhớ em lắm, cuối năm anh về Việt Nam ra mắt gia đình em nhé.", "Bày tỏ tình cảm dồn dập",
                 "Mới quen qua mạng đã hứa hẹn chuyện ra mắt để nạn nhân tin tưởng."),
                ("Anh vừa gửi em kiện quà gồm đồng hồ, nước hoa và 15.000 USD", "Gửi quà giá trị lớn",
                 "Kiện quà có tiền mặt là bước mồi trước khi đòi phí nhận quà."),
            ],
            advice=[
                "Người quen qua mạng gửi quà kèm ngoại tệ thường sẽ có \"hải quan\" gọi đòi phí. Không đóng bất kỳ khoản phí nào.",
                "Rủ người đó gọi video lâu, bật rõ mặt. Kẻ gian thường viện cớ không gọi được.",
            ],
            verification_question="Anh gọi video cho em 5 phút, bật rõ mặt và nói tên công ty anh đang làm được không?",
        ),
        _demo(
            case_id="demo-muon-tien",
            prediction="Sau khoản này, người nhắn sẽ xin vay thêm với lý do khác rồi chặn liên lạc.",
            title="Zalo anh Tuấn hỏi mượn tiền",
            channel="zalo",
            kind="image",
            created_at="2026-11-25T14:40:00+07:00",
            scenario_id="muon-tien-nguoi-quen",
            confidence=0.9,
            step=4,
            messages=[
                _msg(o, "Em ơi đang bận gì không?", 1),
                _msg(o, "Anh đang có việc gấp, app ngân hàng lỗi không chuyển được, em cho anh mượn tạm 8 triệu, chiều anh trả.", 2),
                _msg(m, "Anh gọi em chút được không?", None),
                _msg(o, "Anh đang họp không nghe máy được, em nhắn tin thôi.", 3),
                _msg(o, "Em chuyển vào số 0000 3131 4242 tên PHAM THI GIA giúp anh, tài khoản bên đối tác. Nhanh giúp anh nhé.", 4),
            ],
            entities={"amounts": [8_000_000], "accounts": ["0000 3131 4242"]},
            flagged=[
                ("Anh đang họp không nghe máy được, em nhắn tin thôi.", "Né gọi xác minh",
                 "Người quen thật sẽ nghe máy hoặc gọi lại, kẻ chiếm tài khoản thì luôn né."),
                ("Em chuyển vào số 0000 3131 4242 tên PHAM THI GIA giúp anh, tài khoản bên đối tác.", "Tài khoản nhận không đúng tên người hỏi mượn",
                 "Tên chủ tài khoản khác người đang nhắn là dấu hiệu tài khoản Zalo đã bị chiếm."),
            ],
            advice=[
                "Gọi điện cho anh Tuấn bằng số bạn đã lưu từ trước, không gọi qua Zalo đang nhắn.",
                "Không chuyển tiền vào tài khoản đứng tên người khác.",
            ],
            verification_question="Hôm trước mình gặp nhau ở đâu, anh nhắc lại giúp em được không?",
        ),
        _demo(
            case_id="demo-hoan-tien",
            prediction="Kẻ gian sẽ đòi bạn đọc mã OTP hoặc chuyển một khoản \"phí xác minh\" để nhận tiền hoàn.",
            title="Nhân viên sàn báo hoàn tiền đơn hàng",
            channel="sms",
            kind="text",
            created_at="2026-11-21T10:05:00+07:00",
            scenario_id="hoan-tien-don-hang-ao",
            confidence=0.86,
            step=3,
            messages=[
                _msg(o, "Chào chị, em bên chăm sóc khách hàng sàn thương mại điện tử. Đơn nồi chiên mã DH55120 của chị bị lỗi từ kho ạ.", 1),
                _msg(o, "Bên em hoàn 100% tiền hàng kèm 200.000đ bồi thường. Chị làm thủ tục trong 30 phút kẻo hệ thống khóa lệnh hoàn.", 2),
                _msg(m, "Làm thủ tục thế nào em?", None),
                _msg(o, "Chị kết bạn Zalo số 0900 000 231 rồi điền biểu mẫu ở http://hoantien-donhang.example/xac-nhan giúp em.", 3),
            ],
            entities={"amounts": [200_000], "phones": ["0900 000 231"], "links": ["http://hoantien-donhang.example/xac-nhan"]},
            link_checks=[{
                "url": "http://hoantien-donhang.example/xac-nhan",
                "verdict": "dangerous",
                "reason": "Không phải tên miền của sàn, trang giả dùng để lấy thông tin ngân hàng.",
            }],
            flagged=[
                ("Chị làm thủ tục trong 30 phút kẻo hệ thống khóa lệnh hoàn.", "Hối thúc thời gian",
                 "Ép làm gấp để chị không kịp kiểm tra trên ứng dụng sàn."),
                ("Chị kết bạn Zalo số 0900 000 231 rồi điền biểu mẫu", "Kéo ra ngoài nền tảng",
                 "Sàn thật hoàn tiền ngay trong ứng dụng, không cần kết bạn Zalo hay điền link."),
            ],
            advice=[
                "Mở ứng dụng sàn, xem đơn hàng có thật đang hoàn tiền không. Không bấm link trong tin nhắn.",
                "Không đọc mã OTP và không đăng nhập ngân hàng qua link người lạ gửi.",
            ],
            verification_question="Em gửi thông báo hoàn tiền vào mục tin nhắn trong ứng dụng sàn giúp chị nhé.",
        ),
        _demo(
            case_id="demo-trung-thuong",
            prediction="Sau khoản phí này sẽ có thêm phí thuế, phí niêm phong, phí bảo hiểm cho tới khi bạn hết tiền.",
            title="Gọi báo trúng xe máy",
            channel="call",
            kind="text",
            created_at="2026-11-19T09:30:00+07:00",
            scenario_id="trung-thuong",
            confidence=0.9,
            step=3,
            messages=[
                _msg(o, "Chúc mừng cô đã trúng xe máy trị giá 45 triệu trong chương trình tri ân khách hàng.", 1),
                _msg(m, "Thật hả cháu?", None),
                _msg(o, "Để kích hoạt mã trúng thưởng cô mua kèm một hộp sữa của trung tâm, nhận hàng rồi trả tiền.", 2),
                _msg(o, "Cô chuyển trước 2.000.000đ phí làm hồ sơ và vận chuyển vào số 0000 3232 5353 tên HOANG VAN GIA để kho xuất xe.", 3),
            ],
            entities={"amounts": [45_000_000, 2_000_000], "accounts": ["0000 3232 5353"]},
            flagged=[
                ("Để kích hoạt mã trúng thưởng cô mua kèm một hộp sữa của trung tâm", "Mua hàng để nhận thưởng",
                 "Giải thưởng thật không bắt mua thêm hàng, hàng này thường đắt gấp nhiều lần."),
                ("Cô chuyển trước 2.000.000đ phí làm hồ sơ và vận chuyển", "Nộp phí trước khi nhận thưởng",
                 "Sau khoản này sẽ có thêm phí thuế, phí bảo hiểm cho tới khi cô hết tiền."),
            ],
            advice=[
                "Không có giải thưởng nào bắt nộp tiền trước. Dừng chuyển và chặn số này.",
                "Kể với con cháu trước khi trả tiền bất kỳ khoản \"phí nhận quà\" nào.",
            ],
            verification_question="Cháu cho cô tên công ty và số tổng đài chính thức, cô tự gọi lên hỏi trước đã.",
        ),
        _demo(
            case_id="demo-viec-nhe",
            prediction="Sau khi nạp, bạn sẽ bị báo làm sai thứ tự và phải nạp thêm mới rút được tiền.",
            title="Tuyển cộng tác viên làm nhiệm vụ",
            channel="other",
            kind="image",
            created_at="2026-11-26T19:20:00+07:00",
            scenario_id="viec-nhe-luong-cao",
            confidence=0.92,
            step=3,
            messages=[
                _msg(o, "Bên mình tuyển cộng tác viên chốt đơn online, 500k-1tr/ngày, làm tại nhà.", 1),
                _msg(o, "Bạn làm 3 nhiệm vụ đầu, mình chuyển ngay 50k hoa hồng.", 2),
                _msg(m, "Mình nhận được 50k rồi nè.", None),
                _msg(o, "Giờ bạn vào nhóm VIP, nạp trước 3.000.000đ làm nhiệm vụ, xong hoàn lại kèm 30% hoa hồng.", 3),
            ],
            entities={"amounts": [50_000, 3_000_000]},
            flagged=[
                ("Bạn làm 3 nhiệm vụ đầu, mình chuyển ngay 50k hoa hồng.", "Trả tiền thật lần đầu",
                 "Khoản nhỏ trả thật để bạn tin, rồi mới đòi nạp số lớn."),
                ("nạp trước 3.000.000đ làm nhiệm vụ, xong hoàn lại kèm 30% hoa hồng", "Đòi nạp tiền để làm việc",
                 "Việc thật không bao giờ bắt người làm nạp tiền trước."),
            ],
            advice=[
                "Dừng ở đây, không nạp thêm. Khoản 50k là mồi để bạn nạp số lớn hơn.",
                "Sau lần nạp này thường sẽ có lỗi \"sai thứ tự\" bắt nạp tiếp mới cho rút.",
            ],
            verification_question="Bạn gửi mình hợp đồng cộng tác có mã số thuế công ty, mình tra trước rồi làm tiếp nhé.",
        ),
        _demo(
            case_id="demo-tong-tien",
            prediction="Kẻ gian sẽ đòi bạn chuyển tiền gấp trong vài giờ để \"xóa clip\".",
            title="Người lạ dọa tung clip",
            channel="messenger",
            kind="image",
            created_at="2026-11-27T23:10:00+07:00",
            scenario_id="tong-tien-hinh-anh-nhay-cam",
            confidence=0.87,
            step=3,
            messages=[
                _msg(o, "Anh ơi em ở một mình buồn quá, nói chuyện với em chút nhé.", 1),
                _msg(o, "Mình gọi video cho nhau đi, em bật camera trước nè.", 2),
                _msg(o, "Tao ghi lại hết rồi. Không muốn vợ con với cơ quan mày nhận được clip thì làm theo lời tao.", 3),
                _msg(m, "Bạn muốn gì?", None),
            ],
            flagged=[
                ("Mình gọi video cho nhau đi, em bật camera trước nè.", "Dụ gọi video nhạy cảm",
                 "Kẻ gian quay lại màn hình để có clip dùng tống tiền."),
                ("Không muốn vợ con với cơ quan mày nhận được clip thì làm theo lời tao.", "Đe dọa phát tán",
                 "Đe dọa để ép chuyển tiền ngay, trả tiền không làm họ xóa clip."),
            ],
            advice=[
                "Không chuyển tiền. Trả lần đầu thì họ sẽ đòi tiếp nhiều lần.",
                "Chụp lại tin nhắn, báo cáo tài khoản và trình báo công an. Có thể khóa danh sách bạn bè tạm thời.",
            ],
            verification_question="Không cần hỏi lại người này. Bạn lưu bằng chứng và báo công an hoặc người thân tin cậy.",
        ),
        _demo(
            case_id="demo-bat-coc",
            prediction="Nếu chuyển tiền, kẻ gian sẽ đòi thêm tiền xe hoặc chi phí khác rồi cắt liên lạc.",
            title="Cuộc gọi báo con gái bị giữ",
            channel="call",
            kind="text",
            created_at="2026-11-28T15:05:00+07:00",
            scenario_id="bat-coc-online",
            confidence=0.89,
            step=4,
            messages=[
                _msg(o, "[Video con gái ông bà bị dán băng keo miệng, ngồi trong phòng tối]", 3),
                _msg(m, "Cho tôi nói chuyện với con tôi.", None),
                _msg(o, "Con gái ông bà đang trong tay chúng tôi. Chuyển 80.000.000đ vào số 0000 3434 6565 trong 30 phút.", 4),
                _msg(o, "Không được báo công an, không được gọi cho ai, nếu không thì đừng trách.", 4),
            ],
            entities={"amounts": [80_000_000], "accounts": ["0000 3434 6565"]},
            flagged=[
                ("Chuyển 80.000.000đ vào số 0000 3434 6565 trong 30 phút.", "Đòi tiền chuộc gấp",
                 "Ép thời gian để bố mẹ không kịp gọi cho con hay người quen của con."),
                ("Không được báo công an, không được gọi cho ai", "Cô lập gia đình",
                 "Kẻ gian sợ bị phát hiện con vẫn an toàn, chỉ đang bị lừa ở một nơi khác."),
            ],
            advice=[
                "Gọi ngay cho con bằng số quen thuộc, gọi cả bạn bè, chủ nhà trọ, nhà trường của con.",
                "Gọi 113 hoặc công an gần nhất. Nhiều vụ \"bắt cóc online\" là con đang bị lừa tự nhốt mình ở nhà nghỉ.",
            ],
            verification_question="Gọi cho con và người ở cạnh con, hỏi con đang ở đâu trước khi làm gì khác.",
        ),
        _demo(
            case_id="demo-dat-hang",
            prediction="Sau khi nhận tiền ứng trước, \"khách\" và \"nhà cung cấp\" sẽ cùng chặn liên lạc với bạn.",
            title="Khách đặt 20 bộ máy tính cho trường",
            channel="zalo",
            kind="text",
            created_at="2026-11-24T08:45:00+07:00",
            scenario_id="dat-hang-nho-ung-tien",
            confidence=0.84,
            step=4,
            messages=[
                _msg(o, "Anh là bạn anh Long, bên trường anh cần lắp 20 bộ máy tính, em báo giá giúp anh.", 1),
                _msg(o, "Giá vậy được, anh chốt. Anh gửi em bảng kê có dấu của trường đây.", 2),
                _msg(o, "Trường cần thêm 40 bộ bàn ghế, anh có chỗ quen bán rẻ, em ghép vào hóa đơn giúp anh.", 3),
                _msg(o, "Bên bàn ghế chỉ giao khi nhận đủ tiền, em ứng trước 45.000.000đ vào số 0000 3535 7676, cuối tuần trường thanh toán cả.", 4),
            ],
            entities={"amounts": [45_000_000], "accounts": ["0000 3535 7676"]},
            flagged=[
                ("Trường cần thêm 40 bộ bàn ghế, anh có chỗ quen bán rẻ, em ghép vào hóa đơn giúp anh.", "Ghép đơn hàng lạ",
                 "Đơn thật không nhờ người bán ứng tiền mua hàng bên thứ ba."),
                ("em ứng trước 45.000.000đ vào số 0000 3535 7676", "Đòi ứng tiền trước",
                 "Tiền chuyển đi là mất, đơn máy tính lớn chỉ là mồi."),
            ],
            advice=[
                "Gọi trực tiếp lên trường theo số trên trang chính thức để hỏi đơn này có thật không.",
                "Không ứng tiền cho nhà cung cấp do khách giới thiệu.",
            ],
            verification_question="Anh cho em số phòng kế toán của trường, em gọi xác nhận đơn rồi mới đặt hàng.",
        ),
    ]
