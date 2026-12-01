"""Che số điện thoại và số tài khoản trong ảnh chụp trước khi gửi model.

Tesseract đọc chữ ngay trên máy chủ. Mỗi số tìm thấy bị phủ một ô trắng ghi mã như [SO_TK_1], dùng chung
bảng mã với pii.mask() nên model chép lại mã và unmask() trả số thật cho backend.

Không có tesseract, đọc lỗi hoặc quá giờ thì gửi ảnh gốc và ghi log cảnh báo, để luồng phân tích không vỡ.
Tắt bằng LLM_MASK_IMAGE_PII=false.
"""
import hashlib
import io
import logging
import os
import re
import shutil
import subprocess
import threading
import time
from collections import OrderedDict

if __package__:
    from . import pii
else:  # chạy trực tiếp trong thư mục ai/
    import pii

log = logging.getLogger("ai")

# OCR chỉ cần chữ số nên dùng gói tiếng Anh, nhanh hơn gói tiếng Việt
_LANG = "eng"
# Ký tự hay bị đọc nhầm trong cụm số
_DIGIT_FIX = str.maketrans({"O": "0", "o": "0", "D": "0", "I": "1", "l": "1", "|": "1", "!": "1"})
_HAS_DIGITS = re.compile(r"\d.*\d")
_CACHE_SIZE = 16
_cache = OrderedDict()
_cache_lock = threading.Lock()  # FastAPI gọi từ nhiều luồng
_warned = False


def enabled():
    return os.environ.get("LLM_MASK_IMAGE_PII", "true").strip().lower() not in ("false", "0", "no")


def _timeout():
    try:
        return max(1.0, float(os.environ.get("OCR_TIMEOUT_SECONDS", "8")))
    except ValueError:
        return 8.0


def _tesseract():
    return os.environ.get("TESSERACT_CMD") or shutil.which("tesseract")


def _ocr_words(png_bytes):
    """Danh sách (chữ, trái, trên, rộng, cao) Tesseract đọc được."""
    key = hashlib.sha256(png_bytes).hexdigest()
    with _cache_lock:
        if key in _cache:
            _cache.move_to_end(key)
            return _cache[key]
    cmd = _tesseract()
    if not cmd:
        raise FileNotFoundError("không tìm thấy tesseract")
    # psm 11: tìm càng nhiều chữ càng tốt, hợp với bong bóng chat nằm rải rác
    proc = subprocess.run(
        [cmd, "stdin", "stdout", "-l", _LANG, "--psm", "11", "tsv"],
        input=png_bytes,
        capture_output=True,
        timeout=_timeout(),
        check=True,
    )
    words = []
    for line in proc.stdout.decode("utf-8", "replace").splitlines()[1:]:
        cols = line.split("\t")
        if len(cols) < 12 or cols[0] != "5":
            continue
        text = cols[11].strip()
        if not text:
            continue
        left, top, width, height = (int(c) for c in cols[6:10])
        words.append((text, left, top, width, height))
    with _cache_lock:
        _cache[key] = words
        if len(_cache) > _CACHE_SIZE:
            _cache.popitem(last=False)
    return words


def _rows(words):
    """Gom từ thành dòng theo vị trí, để số viết tách nhóm (0900 000 001) nằm chung một dòng."""
    bands = []
    for w in sorted(words, key=lambda w: w[2] + w[4] / 2):
        cy = w[2] + w[4] / 2
        if bands:
            band = bands[-1]
            bcy = sum(x[2] + x[4] / 2 for x in band) / len(band)
            if abs(cy - bcy) < 0.5 * max(w[4], max(x[4] for x in band)):
                band.append(w)
                continue
        bands.append([w])
    rows = []
    for band in bands:
        band.sort(key=lambda w: w[1])
        row = [band[0]]
        for w in band[1:]:
            last = row[-1]
            # Khoảng trống quá rộng là sang bong bóng khác cùng hàng
            if w[1] - (last[1] + last[3]) > 3 * max(w[4], last[4]):
                rows.append(row)
                row = [w]
            else:
                row.append(w)
        rows.append(row)
    return rows


def _fix(token):
    """Sửa ký tự đọc nhầm khi cả từ là một cụm số (OOOO, 09OO, l234), chữ thường giữ nguyên."""
    fixed = token.translate(_DIGIT_FIX)
    core = fixed.strip(".,:;()[]")
    if core.isdigit() and (_HAS_DIGITS.search(token) or len(core) >= 3):
        return fixed
    return token


def _box(ws):
    return (
        min(w[1] for w in ws),
        min(w[2] for w in ws),
        max(w[1] + w[3] for w in ws),
        max(w[2] + w[4] for w in ws),
    )


def _scan(row_list, found, only_across=False):
    """Tìm số trong các dòng ghép liền nhau. only_across: chỉ lấy số vắt qua chỗ xuống dòng."""
    parts, spans, pos = [], [], 0
    for ri, row in enumerate(row_list):
        for w in row:
            t = _fix(w[0])
            parts.append(t)
            spans.append((pos, pos + len(t), ri, w))
            pos += len(t) + 1
    line = " ".join(parts)
    taken = []
    for kind, pattern in (("SO_DT", pii._PHONE), ("SO_TK", pii._ACCOUNT)):
        for m in pattern.finditer(line):
            if any(m.start() < e and s < m.end() for s, e in taken):
                continue
            hit = [(ri, w) for s, e, ri, w in spans if s < m.end() and m.start() < e]
            rows_hit = sorted({ri for ri, _ in hit})
            if only_across and len(rows_hit) < 2:
                continue
            taken.append((m.start(), m.end()))
            boxes = [_box([w for ri, w in hit if ri == r]) for r in rows_hit]
            found.append((kind, m.group(0), boxes))


def find_numbers(words):
    """Trả danh sách (loại, số đọc được, các hộp (x0, y0, x1, y1)) cho số điện thoại và số tài khoản.

    Một số có thể bị bong bóng chat ngắt xuống dòng, khi đó có hai hộp.
    """
    found = []
    rows = _rows(words)
    for row in rows:
        _scan([row], found)
    # Ghép cuối dòng trên với đầu dòng ngay dưới trong cùng cột chữ
    for a in rows:
        ax0, ay0, ax1, ay1 = _box(a)
        h = ay1 - ay0
        for b in rows:
            bx0, by0, bx1, by1 = _box(b)
            if 0 <= by0 - ay1 <= 0.8 * h and abs(bx0 - ax0) <= 2 * h:
                _scan([a, b], found, only_across=True)
    # Bỏ số ghép qua dòng nếu đè lên số đã tìm thấy trọn trong một dòng
    kept = []
    for item in found:
        if not any(_overlap(bx, kb) for k in kept for kb in k[2] for bx in item[2]):
            kept.append(item)
    return kept


def _overlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _font(size):
    from PIL import ImageFont

    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow cũ không nhận size
        return ImageFont.load_default()


def _draw(img, found, mapping):
    from PIL import ImageDraw

    draw = ImageDraw.Draw(img)
    for kind, raw, boxes in found:
        code = pii.code_for(kind, raw, mapping)
        # Mã ghi ở hộp đầu, phần số bị ngắt xuống dòng chỉ phủ trắng
        for i, box in enumerate(boxes):
            _cover(draw, box, code if i == 0 else "")


def _cover(draw, box, code):
    x0, y0, x1, y1 = box
    pad = max(2, (y1 - y0) // 6)
    x0, y0, x1, y1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
    size = max(10, int((y1 - y0) * 0.75))
    font = _font(size)
    while size > 10 and draw.textlength(code, font=font) > x1 - x0 - 2 * pad:
        size -= 1
        font = _font(size)
    x1 = max(x1, x0 + int(draw.textlength(code, font=font)) + 2 * pad)
    draw.rectangle((x0, y0, x1, y1), fill="white", outline="black")
    if code:
        draw.text(((x0 + x1) / 2, (y0 + y1) / 2), code, fill="black", font=font, anchor="mm")


def mask_image(image_bytes, mapping):
    """Trả ảnh đã che (hoặc ảnh gốc nếu không thấy số hay OCR lỗi). Thêm mã mới vào mapping."""
    global _warned
    started = time.monotonic()
    try:
        from PIL import Image

        img = Image.open(io.BytesIO(image_bytes))
        img.load()
        img = img.convert("RGB")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        found = find_numbers(_ocr_words(buf.getvalue()))
        if not found:
            log.info("ocr_mask found=0 secs=%.2f", time.monotonic() - started)
            return image_bytes
        _draw(img, found, mapping)
        out = io.BytesIO()
        if image_bytes.startswith(bytes([0xFF, 0xD8])):
            img.save(out, format="JPEG", quality=92)
        else:
            img.save(out, format="PNG")
        log.info("ocr_mask found=%d secs=%.2f", len(found), time.monotonic() - started)
        return out.getvalue()
    except FileNotFoundError:
        if not _warned:
            log.warning("ocr_mask bỏ qua: máy chủ chưa cài tesseract, ảnh gửi nguyên")
            _warned = True
        return image_bytes
    except Exception as e:  # OCR hỏng không được làm hỏng phân tích
        log.warning("ocr_mask lỗi %s, ảnh gửi nguyên", type(e).__name__)
        return image_bytes
