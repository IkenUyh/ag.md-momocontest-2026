"""Client gọi model qua API kiểu OpenAI. Chỉ dùng thư viện chuẩn. Key đọc từ biến môi trường hoặc ai/.env."""
import base64
import json
import logging
import os
import time
import urllib.request
from pathlib import Path


def _load_env():
    f = Path(__file__).with_name(".env")
    if f.exists():
        for line in f.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


_load_env()


def chat(prompt, image_bytes=None, model=None, timeout=55):
    """Trả về (text, usage, giây). Ảnh JPEG, PNG hoặc WebP."""
    content = [{"type": "text", "text": prompt}]
    if image_bytes:
        b64 = base64.b64encode(image_bytes).decode()
        mime = "image/jpeg" if image_bytes.startswith(bytes([0xFF, 0xD8])) else "image/webp" if image_bytes[8:12] == b"WEBP" else "image/png"
        content.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}})
    body = json.dumps({"model": model or os.environ["LLM_MODEL"], "messages": [{"role": "user", "content": content}]}).encode()
    req = urllib.request.Request(
        os.environ["LLM_BASE_URL"] + "/v1/chat/completions",
        body,
        # User-Agent riêng vì Cloudflare chặn mặc định của Python (lỗi 1010)
        {"Authorization": "Bearer " + os.environ["LLM_API_KEY"], "Content-Type": "application/json", "User-Agent": "momo-contest/0.1"},
    )
    t = time.time()
    d = json.load(urllib.request.urlopen(req, timeout=timeout))
    logging.getLogger("ai").info("model=%s tokens=%s secs=%.1f", model or os.environ["LLM_MODEL"], d.get("usage"), time.time() - t)
    return d["choices"][0]["message"]["content"], d.get("usage", {}), time.time() - t
