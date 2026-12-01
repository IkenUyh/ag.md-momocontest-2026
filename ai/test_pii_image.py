"""Kiểm tra che số trong ảnh, không gọi mạng: python ai/test_pii_image.py

Phần gom dòng và tìm số chạy mọi nơi. Phần OCR thật chỉ chạy khi máy có tesseract (image backend có sẵn).
"""
import os

import llm
import pii
import pii_image


def w(text, left, top, width=60, height=30):
    return (text, left, top, width, height)


# Số viết tách nhóm nằm chung một dòng, số tiền và giờ giữ nguyên
words = [
    w("Goi", 10, 100), w("0900", 80, 100), w("000", 150, 102), w("001", 220, 100),
    w("Chuyen", 10, 200), w("45.000.000d", 80, 200, 150), w("luc", 240, 200), w("10:05", 310, 200),
]
found = pii_image.find_numbers(words)
assert [(k, raw) for k, raw, _ in found] == [("SO_DT", "0900 000 001")], found
assert found[0][2] == [(80, 100, 280, 132)], found

# Ký tự đọc nhầm trong cụm số (O thay 0, l thay 1)
found = pii_image.find_numbers([w("STK", 10, 100), w("OOOO", 80, 100), w("llll", 150, 100), w("2222", 220, 100)])
assert [(k, raw) for k, raw, _ in found] == [("SO_TK", "0000 1111 2222")], found

# Số tài khoản bị bong bóng chat ngắt xuống dòng: hai hộp, một số
words = [
    w("Em", 180, 1435, 60, 47), w("chuyen", 250, 1435, 120, 47), w("coc", 390, 1435, 90, 47),
    w("so", 580, 1436, 40, 37),
    w("0000", 630, 1436, 90, 37), w("3333", 740, 1436, 90, 37),
    w("4444", 181, 1504, 100, 32), w("truoc", 414, 1499, 120, 46),
]
found = pii_image.find_numbers(words)
assert len(found) == 1 and found[0][0] == "SO_TK" and len(found[0][2]) == 2, found

# Hai bong bóng cùng hàng cách xa nhau không bị ghép thành một số
found = pii_image.find_numbers([w("0000", 10, 100), w("1111", 80, 100), w("2222", 900, 100)])
assert found == [], found

# Dùng chung bảng mã với phần chữ: cùng số ra cùng mã
mapping = {}
_, mapping = pii.mask("goi 0900 000 001", mapping)
assert pii.code_for("SO_DT", "0900000001", mapping) == "[SO_DT_1]"
assert pii.code_for("SO_TK", "0000 1111 2222", mapping) == "[SO_TK_1]" and len(mapping) == 2

# Không có tesseract: gửi ảnh gốc, không lỗi
os.environ["TESSERACT_CMD"] = ""
saved_which = pii_image.shutil.which
pii_image.shutil.which = lambda _name: None
with open(os.path.join(os.path.dirname(__file__), "testset", "images", "lua-027.png"), "rb") as f:
    png = f.read()
assert pii_image.mask_image(png, {}) == png
pii_image.shutil.which = saved_which
del os.environ["TESSERACT_CMD"]

# llm.chat che số trong ảnh rồi trả số thật trong kết quả
sent = {}


def fake_mask_image(image_bytes, mapping):
    pii.code_for("SO_TK", "0000 5555 6666", mapping)
    return b"masked"


def fake_raw(prompt, image_bytes, model, timeout, **kw):
    sent.update(prompt=prompt, image=image_bytes)
    return '{"accounts": ["[SO_TK_1]"]}', {}, 0.1


saved = pii_image.mask_image, llm._chat_raw
pii_image.mask_image, llm._chat_raw = fake_mask_image, fake_raw
text, _, _ = llm.chat("đọc ảnh", image_bytes=b"goc", model="x")
assert sent["image"] == b"masked" and pii.NOTE in sent["prompt"], sent
assert text == '{"accounts": ["0000 5555 6666"]}', text
os.environ["LLM_MASK_IMAGE_PII"] = "false"
llm.chat("đọc ảnh", image_bytes=b"goc", model="x")
assert sent["image"] == b"goc"
del os.environ["LLM_MASK_IMAGE_PII"]
pii_image.mask_image, llm._chat_raw = saved

# OCR thật trên ảnh mẫu có cả số điện thoại và số tài khoản
if pii_image._tesseract():
    path = os.path.join(os.path.dirname(__file__), "testset", "images", "lua-027.png")
    with open(path, "rb") as f:
        original = f.read()
    mapping = {}
    masked = pii_image.mask_image(original, mapping)
    assert masked != original
    assert sorted(mapping.values()) == ["0000 5555 6666", "0900 000 023"], mapping
    print("ok (có OCR thật)")
else:
    print("ok (bỏ qua OCR thật vì máy không có tesseract)")
