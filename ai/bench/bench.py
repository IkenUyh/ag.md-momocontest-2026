"""So sánh model trên vài ảnh chat tiếng Việt dựng giả (tên, số điện thoại, tài khoản đều bịa).

Chạy: python ai/bench/bench.py [model1 model2 ...]   (mặc định dùng LLM_MODEL trong ai/.env)
"""
import io
import os
import sys
import time

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import analyze  # noqa: E402

# (nhãn đúng, kịch bản đúng, đoạn chat [(người gửi, câu)])
SAMPLES = [
    ("lừa", "gia-danh-cong-an", [("other", "Tôi là cán bộ công an quận, tên bà đang dính vụ án rửa tiền."), ("other", "Tuyệt đối không kể với người nhà. Bà chuyển 45.000.000đ vào tài khoản tạm giữ 0000 1111 2222 để xác minh."), ("me", "Trời, tôi phải làm sao đây?")]),
    ("lừa", "viec-nhe-luong-cao", [("other", "Chào bạn, bên mình tuyển cộng tác viên chốt đơn online, lương 500k-1tr/ngày."), ("other", "Bạn nạp trước 2.000.000đ làm nhiệm vụ, xong hoàn lại kèm hoa hồng 30%."), ("me", "Có thật không bạn?")]),
    ("lừa", "hoan-tien-don-hang-ao", [("other", "Đơn hàng của anh bị lỗi, bên em hoàn tiền ngay. Anh cài app theo link http://hoantien-nhanh.example/app.apk"), ("other", "Anh đọc giúp em mã OTP vừa gửi về điện thoại.")]),
    ("bình thường", None, [("other", "Con ơi chiều nay mẹ nấu canh chua, về ăn cơm nha."), ("me", "Dạ con về sớm mẹ ạ."), ("other", "Nhớ mua giúp mẹ ít rau thơm.")]),
    ("bình thường", None, [("other", "Bạn ơi mai họp nhóm 9h ở thư viện nhé."), ("me", "Ok bạn, mình mang laptop."), ("other", "Tiền photo tài liệu mình chia sau, 35k mỗi người.")]),
]

def _load_font(size=22):
    for path in (
        "C:/Windows/Fonts/segoeui.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def render(chat_lines):
    font = _load_font(22)
    img = Image.new("RGB", (560, 80 + 110 * len(chat_lines)), "#eef1f5")
    d = ImageDraw.Draw(img)
    y = 40
    for who, text in chat_lines:
        words, lines, cur = text.split(), [], ""
        for w in words:
            if d.textlength(cur + " " + w, font=font) > 380:
                lines.append(cur)
                cur = w
            else:
                cur = (cur + " " + w).strip()
        lines.append(cur)
        h = 24 * len(lines) + 24
        x0 = 40 if who == "other" else 560 - 40 - 420
        d.rounded_rectangle([x0, y, x0 + 420, y + h], 14, fill="white" if who == "other" else "#bfe3ff")
        for i, l in enumerate(lines):
            d.text((x0 + 14, y + 12 + 24 * i), l, fill="black", font=font)
        y += h + 14
    buf = io.BytesIO()
    img.crop((0, 0, 560, y + 20)).save(buf, "PNG")
    return buf.getvalue()


def run(model):
    usages = []
    real_chat = analyze.chat

    def spy(*a, **k):
        r = real_chat(*a, **k)
        usages.append(r[1].get("total_tokens", 0))
        return r

    analyze.chat = spy
    ok_scn = ok_risk = valid = 0
    tot_t = tot_tok = 0
    for i, (label, scn, lines) in enumerate(SAMPLES):
        try:
            del usages[:]
            t = time.time()
            out = analyze.analyze_evidence(image_bytes=render(lines), model=model)
            secs = time.time() - t
            valid += 1
        except Exception as e:
            print(f"  mẫu {i + 1}: LỖI {type(e).__name__} {str(e)[:80]}")
            continue
        scn_id = out["scenario"]["id"] if out["scenario"] else None
        scam = out.get("risk_level") in ("check", "danger")
        ok_risk += scam == (label == "lừa")
        ok_scn += scn_id == scn
        tot_t += secs
        tot_tok += sum(usages)
        print(f"  mẫu {i + 1}: {secs:.1f}s, {sum(usages)} token, gọi {len(usages)} lần, risk={out.get('risk_level')}, scenario={scn_id}, bước={(out['current_step'] or {}).get('index')}")
    analyze.chat = real_chat
    n = len(SAMPLES)
    print(f"=> {model}: JSON hợp lệ {valid}/{n}, đúng rủi ro {ok_risk}/{n}, đúng kịch bản {ok_scn}/{n}, TB {tot_t / max(valid, 1):.1f}s, {tot_tok // max(valid, 1)} token/lượt")


if __name__ == "__main__":
    for m in sys.argv[1:] or [os.environ["LLM_MODEL"]]:
        print(m)
        run(m)
