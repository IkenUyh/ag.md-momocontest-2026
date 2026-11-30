"""Kiểm tra che số điện thoại, số tài khoản trước khi gửi model, không gọi mạng: python ai/test_pii.py"""
import json
import os

import llm
import pii

# Số điện thoại và số tài khoản bị che, số tiền và ngày giờ giữ nguyên
text = (
    "Đối tượng: gọi lại số 0900 000 001 hoặc +84 900 000 002 nhé.\n"
    "Chuyển 45.000.000đ vào STK 0000 1111 2222, tên TRAN VAN GIA.\n"
    "Phí 300000000 đồng, hạn 23/11/2026 lúc 10:05, mã đơn 2026-11-23.\n"
    "Nhắc lại: STK 000011112222 và số 0900.000.001."
)
masked, mapping = pii.mask(text)
for raw in ("0900 000 001", "+84 900 000 002", "0000 1111 2222", "000011112222", "0900.000.001"):
    assert raw not in masked, raw
for kept in ("45.000.000đ", "300000000 đồng", "23/11/2026", "10:05", "2026-11-23"):
    assert kept in masked, kept
# Cùng một số dù viết khác nhau ra cùng một mã
assert masked.count("[SO_TK_1]") == 2 and "[SO_TK_2]" not in masked, masked
assert masked.count("[SO_DT_1]") == 2 and masked.count("[SO_DT_2]") == 1, masked

# Số tiền trong JSON không bị coi là số tài khoản
tx, m2 = pii.mask(json.dumps({"amount_vnd": 450000000, "note": "ck 0000 1111 2222"}))
assert '"amount_vnd": 450000000' in tx and "[SO_TK_1]" in tx and len(m2) == 1, tx

# Unmask trả số gốc, mã bịa giữ nguyên, mã thiếu ngoặc vẫn đổi được
out = pii.unmask('{"accounts": ["[SO_TK_1]"], "quote": "gọi SO_DT_1 ngay", "x": "[SO_TK_9]"}', mapping)
data = json.loads(out)
assert data["accounts"] == ["0000 1111 2222"], data
assert data["quote"] == "gọi 0900 000 001 ngay", data
assert data["x"] == "[SO_TK_9]", data

# chat() gửi bản đã che và trả bản đã mở
seen = {}


def fake_raw(prompt, image_bytes, model, timeout):
    seen["prompt"] = prompt
    return '{"accounts": ["[SO_TK_1]"]}', {}, 0.1


llm._chat_raw = fake_raw
res, _, _ = llm.chat("STK 0000 1111 2222", model="fake")
assert "0000 1111 2222" not in seen["prompt"] and seen["prompt"].startswith(pii.NOTE), seen
assert json.loads(res)["accounts"] == ["0000 1111 2222"], res

# Tắt bằng biến môi trường
os.environ["LLM_MASK_PII"] = "false"
llm.chat("STK 0000 1111 2222", model="fake")
assert "0000 1111 2222" in seen["prompt"], seen
os.environ.pop("LLM_MASK_PII")

# Prompt không có số thì không thêm ghi chú
llm.chat("xin chào", model="fake")
assert seen["prompt"] == "xin chào", seen

# system_prompt giữ nguyên, chỉ che prompt (user message)
seen_sys = {}


def fake_raw_sys(prompt, image_bytes, model, timeout, system_prompt=None, response_format=None):
    seen_sys["prompt"] = prompt
    seen_sys["system_prompt"] = system_prompt
    seen_sys["response_format"] = response_format
    return '{"accounts": ["[SO_TK_1]"]}', {}, 0.1


llm._chat_raw = fake_raw_sys
res, _, _ = llm.chat(
    "STK 0000 1111 2222",
    model="fake",
    system_prompt="Hệ thống mẫu 0900 000 001 giữ nguyên",
    response_format={"type": "json_object"},
)
assert "0000 1111 2222" not in seen_sys["prompt"] and seen_sys["prompt"].startswith(pii.NOTE)
assert seen_sys["system_prompt"] == "Hệ thống mẫu 0900 000 001 giữ nguyên"
assert seen_sys["response_format"] == {"type": "json_object"}
assert json.loads(res)["accounts"] == ["0000 1111 2222"], res

print("ok")
