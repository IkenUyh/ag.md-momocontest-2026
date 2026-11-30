"""Che số điện thoại và số tài khoản trong prompt trước khi gửi model, rồi trả lại số thật trong kết quả.

Model chỉ thấy mã như [SO_DT_1], [SO_TK_1]. Backend vẫn nhận số thật trong entities, câu trích và đơn tố giác
vì unmask() thay mã về số gốc. Số nằm trong ảnh chụp được che riêng bằng OCR ở pii_image.py, dùng chung bảng mã.
"""
import re

# Số di động/cố định Việt Nam: 0 hoặc +84 rồi 9 chữ số, cho phép cách bằng dấu cách, chấm, gạch
_PHONE = re.compile(r"(?<![\w+])(?:\+84|84|0)(?:[ .\-]?\d){9}(?!\d)")
# Số tài khoản: 9 đến 19 chữ số, cho phép nhóm cách bằng một dấu cách hoặc gạch (không dùng dấu chấm,
# vì "45.000.000" là số tiền)
_ACCOUNT = re.compile(r"(?<!\w)(?<!\d[.,])\d(?:[ \-]?\d){8,18}(?!\w|[.,]\d|\s*(?:đ|đồng|vnd|vnđ|k|tr|triệu|nghìn|ngàn|%)(?!\w))", re.IGNORECASE)
# Số trong JSON của khóa tiền thì không phải số tài khoản
_MONEY_KEY = re.compile(r'"(?:amount|amount_vnd|amount_total|so_tien)[^"]*"\s*:\s*$')
_TOKEN = re.compile(r"\[?\b(SO_DT|SO_TK)_(\d+)\b\]?")

NOTE = (
    "Số điện thoại và số tài khoản trong dữ liệu và trong ảnh đã được thay bằng mã dạng [SO_DT_1], [SO_TK_1] "
    "(trong ảnh là ô che có ghi mã) để bảo vệ người dùng. Coi mỗi mã là một số thật khác nhau; khi trích, "
    "chép lời thoại hoặc liệt kê thì chép nguyên mã, không đoán số."
)


def _digits(kind, raw):
    digits = re.sub(r"\D", "", raw)
    if kind == "SO_DT" and digits.startswith("84"):
        digits = "0" + digits[2:]
    return digits


def code_for(kind, raw, mapping):
    """Mã của một số trong bảng mã (thêm mới nếu chưa có). Cùng một số (bỏ dấu cách) luôn ra cùng một mã."""
    digits = _digits(kind, raw)
    prefix = f"[{kind}_"
    n = 0
    for code, value in mapping.items():
        if code.startswith(prefix):
            n += 1
            if _digits(kind, value) == digits:
                return code
    code = f"{prefix}{n + 1}]"
    mapping[code] = raw
    return code


def mask(text, mapping=None):
    """Trả (chữ đã che, bảng mã -> số gốc). Truyền mapping để dùng tiếp bảng mã đã có."""
    mapping = {} if mapping is None else mapping

    def _sub(kind):
        def repl(m):
            if kind == "SO_TK" and _MONEY_KEY.search(m.string[max(0, m.start() - 40) : m.start()]):
                return m.group(0)
            return code_for(kind, m.group(0), mapping)

        return repl

    out = _PHONE.sub(_sub("SO_DT"), text)
    out = _ACCOUNT.sub(_sub("SO_TK"), out)
    return out, mapping


def unmask(text, mapping):
    """Thay mã về số gốc. Mã model tự bịa (không có trong bảng) giữ nguyên."""
    if not mapping:
        return text

    def repl(m):
        return mapping.get(f"[{m.group(1)}_{m.group(2)}]", m.group(0))

    return _TOKEN.sub(repl, text)
