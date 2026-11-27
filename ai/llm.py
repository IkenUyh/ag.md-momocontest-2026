"""Client gọi model: API kiểu OpenAI, hoặc Amazon Bedrock khi tên model bắt đầu bằng "bedrock:".

Chỉ dùng thư viện chuẩn. Key đọc từ biến môi trường hoặc ai/.env.
"""
import base64
import json
import logging
import os
import time
import urllib.parse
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


def _image_format(data):
    return "jpeg" if data.startswith(bytes([0xFF, 0xD8])) else "webp" if data[8:12] == b"WEBP" else "png"


def _bedrock(model, prompt, image_bytes, timeout):
    """Converse API, xác thực bằng Bedrock API key (tối đa 12 giờ)."""
    content = [{"text": prompt}]
    if image_bytes:
        content.insert(0, {"image": {"format": _image_format(image_bytes), "source": {"bytes": base64.b64encode(image_bytes).decode()}}})
    region = os.environ.get("BEDROCK_REGION", "us-east-1")
    req = urllib.request.Request(
        f"https://bedrock-runtime.{region}.amazonaws.com/model/{urllib.parse.quote(model, safe='')}/converse",
        json.dumps({"messages": [{"role": "user", "content": content}], "inferenceConfig": {"maxTokens": 8000}}).encode(),
        {"Authorization": "Bearer " + os.environ["AWS_BEARER_TOKEN_BEDROCK"], "Content-Type": "application/json"},
    )
    d = json.load(urllib.request.urlopen(req, timeout=timeout))
    u = d.get("usage", {})
    usage = {"prompt_tokens": u.get("inputTokens", 0), "completion_tokens": u.get("outputTokens", 0), "total_tokens": u.get("totalTokens", 0)}
    # Bỏ khối suy luận, chỉ lấy chữ trả lời
    return "".join(c.get("text", "") for c in d["output"]["message"]["content"]), usage


def chat(prompt, image_bytes=None, model=None, timeout=55):
    """Trả về (text, usage, giây). Ảnh JPEG, PNG hoặc WebP."""
    model = model or os.environ["LLM_MODEL"]
    if model.startswith("bedrock:"):
        t = time.time()
        text, usage = _bedrock(model.removeprefix("bedrock:"), prompt, image_bytes, timeout)
        logging.getLogger("ai").info("model=%s tokens=%s secs=%.1f", model, usage, time.time() - t)
        return text, usage, time.time() - t
    content = [{"type": "text", "text": prompt}]
    if image_bytes:
        b64 = base64.b64encode(image_bytes).decode()
        content.append({"type": "image_url", "image_url": {"url": f"data:image/{_image_format(image_bytes)};base64,{b64}"}})
    body = json.dumps({"model": model, "messages": [{"role": "user", "content": content}]}).encode()
    req = urllib.request.Request(
        os.environ["LLM_BASE_URL"] + "/v1/chat/completions",
        body,
        # User-Agent riêng vì Cloudflare chặn mặc định của Python (lỗi 1010)
        {"Authorization": "Bearer " + os.environ["LLM_API_KEY"], "Content-Type": "application/json", "User-Agent": "momo-contest/0.1"},
    )
    t = time.time()
    d = json.load(urllib.request.urlopen(req, timeout=timeout))
    logging.getLogger("ai").info("model=%s tokens=%s secs=%.1f", model, d.get("usage"), time.time() - t)
    return d["choices"][0]["message"]["content"], d.get("usage", {}), time.time() - t
