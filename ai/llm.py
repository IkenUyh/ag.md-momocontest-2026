"""Client gọi model: API kiểu OpenAI, hoặc Amazon Bedrock qua botocore (instance profile EC2).

Key và cấu hình đọc từ biến môi trường hoặc ai/.env.
"""
import base64
import http.client
import json
import logging
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

if __package__:
    from . import pii, pii_image
else:  # chạy trực tiếp trong thư mục ai/
    import pii
    import pii_image


class LLMError(RuntimeError):
    """Lỗi gọi model hoặc cấu hình thiếu/sai, không kèm nội dung người dùng."""


class InvalidImageError(LLMError):
    """Model từ chối ảnh đầu vào vì không giải mã được hoặc định dạng ảnh không hợp lệ."""


_NO_RESPONSE_FORMAT_MODELS = set()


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


def _bedrock_client(region, timeout):
    """Tạo client bedrock-runtime dùng IAM instance profile (EC2 IMDSv2) hoặc AWS credential chuẩn."""
    from botocore.config import Config
    from botocore.session import get_session

    t = max(1.0, float(timeout))
    cfg = Config(
        connect_timeout=min(10.0, t),
        read_timeout=t,
        retries={"max_attempts": 1},
    )
    return get_session().create_client("bedrock-runtime", region_name=region, config=cfg)


def _bedrock(model, prompt, image_bytes, timeout, system_prompt=None):
    """Converse API qua botocore (SigV4), tự làm mới credential trên EC2."""
    from botocore.exceptions import BotoCoreError, ClientError, ConnectTimeoutError, ReadTimeoutError

    content = [{"text": prompt}]
    if image_bytes:
        # Converse SDK nhận raw bytes, không mã hóa base64
        content.insert(0, {"image": {"format": _image_format(image_bytes), "source": {"bytes": image_bytes}}})
    region = (os.environ.get("AWS_REGION") or os.environ.get("BEDROCK_REGION") or "us-east-1").strip()
    converse_kwargs = {
        "modelId": model,
        "messages": [{"role": "user", "content": content}],
        "inferenceConfig": {"maxTokens": 8000},
    }
    if system_prompt:
        converse_kwargs["system"] = [{"text": system_prompt}]
    try:
        client = _bedrock_client(region, timeout)
        d = client.converse(**converse_kwargs)
    except (ConnectTimeoutError, ReadTimeoutError) as e:
        raise TimeoutError(f"bedrock timeout: {type(e).__name__}") from e
    except ClientError as e:
        err = e.response.get("Error") or {}
        err_code = str(err.get("Code") or "")
        status_code = (e.response.get("ResponseMetadata") or {}).get("HTTPStatusCode")
        msg = str(err.get("Message") or "").lower()
        if (
            image_bytes
            and (status_code == 400 or err_code == "ValidationException")
            and any(k in msg for k in ("image", "format", "corrupt", "invalid", "decode", "dimension", "pixel", "bytes", "media"))
        ):
            raise InvalidImageError(f"bedrock rejected image: {err_code}") from e
        raise LLMError(f"bedrock error: {type(e).__name__}") from e
    except BotoCoreError as e:
        raise LLMError(f"bedrock error: {type(e).__name__}") from e

    u = d.get("usage", {})
    usage = {
        "prompt_tokens": u.get("inputTokens", 0),
        "completion_tokens": u.get("outputTokens", 0),
        "total_tokens": u.get("totalTokens", 0),
    }
    # Bỏ khối suy luận, chỉ lấy chữ trả lời
    return "".join(c.get("text", "") for c in d["output"]["message"]["content"]), usage


def chat(prompt, image_bytes=None, model=None, timeout=55, system_prompt=None, response_format=None):
    """Trả về (text, usage, giây). Ảnh JPEG, PNG hoặc WebP.

    Số điện thoại và số tài khoản trong prompt được che trước khi gửi và trả lại trong kết quả
    (xem pii.py). Số trong ảnh được che bằng OCR, dùng chung bảng mã (xem pii_image.py).
    Đặt LLM_MASK_PII=false để tắt cả hai, LLM_MASK_IMAGE_PII=false để chỉ tắt phần ảnh.
    """
    model = (model or os.environ.get("LLM_MODEL", "")).strip()
    if not model:
        raise LLMError("chưa đặt LLM_MODEL")
    mapping = {}
    if os.environ.get("LLM_MASK_PII", "true").strip().lower() not in ("false", "0", "no"):
        prompt, mapping = pii.mask(prompt)
        if image_bytes and pii_image.enabled():
            image_bytes = pii_image.mask_image(image_bytes, mapping)
        if mapping:
            prompt = pii.NOTE + "\n\n" + prompt
    extra = {}
    if system_prompt is not None:
        extra["system_prompt"] = system_prompt
    if response_format is not None:
        extra["response_format"] = response_format
    text, usage, secs = _chat_raw(prompt, image_bytes, model, timeout, **extra)
    return pii.unmask(text, mapping), usage, secs


def _chat_completions_url(base_url):
    """Ghép đường dẫn /chat/completions tương thích cả proxy gốc lẫn endpoint /v1 hoặc /openai."""
    base = base_url.strip().rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    if base.endswith(("/v1", "/openai")):
        return base + "/chat/completions"
    return base + "/v1/chat/completions"


def _is_response_format_rejection(body_lower, has_image):
    rf_markers = ("response_format", "json_object", "json_schema", "structured output", "unsupported parameter")
    if any(k in body_lower for k in rf_markers):
        return True
    config_markers = ("api key", "quota", "billing", "unauthorized", "rate limit")
    return not has_image and not any(k in body_lower for k in config_markers)


def _send_openai_request(url, api_key, payload, timeout):
    body = json.dumps(payload).encode()
    try:
        req = urllib.request.Request(
            url,
            body,
            # User-Agent riêng vì Cloudflare chặn mặc định của Python (lỗi 1010)
            {"Authorization": "Bearer " + api_key, "Content-Type": "application/json", "User-Agent": "momo-contest/0.1"},
        )
    except ValueError as e:
        raise LLMError("LLM_BASE_URL không hợp lệ") from e
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def _chat_raw(prompt, image_bytes, model, timeout, system_prompt=None, response_format=None):
    if model.startswith("bedrock:"):
        t = time.time()
        text, usage = _bedrock(
            model.removeprefix("bedrock:"),
            prompt,
            image_bytes,
            timeout,
            system_prompt=system_prompt,
        )
        logging.getLogger("ai").info("model=%s tokens=%s secs=%.1f", model, usage, time.time() - t)
        return text, usage, time.time() - t

    base_url = os.environ.get("LLM_BASE_URL", "").strip().rstrip("/")
    api_key = os.environ.get("LLM_API_KEY", "").strip()
    if not base_url or not api_key:
        raise LLMError("chưa đặt LLM_BASE_URL hoặc LLM_API_KEY")

    content = [{"type": "text", "text": prompt}]
    if image_bytes:
        b64 = base64.b64encode(image_bytes).decode()
        content.append({"type": "image_url", "image_url": {"url": f"data:image/{_image_format(image_bytes)};base64,{b64}"}})
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": content})

    url = _chat_completions_url(base_url)
    use_response_format = response_format is not None and (base_url, model) not in _NO_RESPONSE_FORMAT_MODELS
    payload = {"model": model, "messages": messages}
    reasoning_effort = os.environ.get("LLM_REASONING_EFFORT", "").strip()
    if reasoning_effort:
        payload["reasoning_effort"] = reasoning_effort
    if use_response_format:
        payload["response_format"] = response_format

    t = time.time()
    d = None
    for attempt in range(2):
        try:
            call_timeout = timeout if attempt == 0 else max(1.0, float(timeout) - (time.time() - t))
            d = _send_openai_request(url, api_key, payload, call_timeout)
            break
        except TimeoutError:
            raise
        except urllib.error.HTTPError as e:
            try:
                body_lower = ""
                if e.code in (400, 422) and (use_response_format or (image_bytes and e.code == 400)):
                    try:
                        body_lower = e.read(2048).decode("utf-8", errors="ignore").lower()
                    except Exception:  # noqa: BLE001
                        body_lower = ""

                if attempt == 0 and use_response_format and e.code in (400, 422) and _is_response_format_rejection(body_lower, bool(image_bytes)):
                    _NO_RESPONSE_FORMAT_MODELS.add((base_url, model))
                    logging.getLogger("ai").warning("response_format_unsupported model=%s status=%d", model, e.code)
                    payload.pop("response_format", None)
                    use_response_format = False
                    continue

                if image_bytes and e.code == 400:
                    config_markers = ("model", "api key", "quota", "billing", "unauthorized", "rate limit")
                    image_markers = ("image", "media", "pixel", "dimension", "decode")
                    if any(k in body_lower for k in image_markers) or not any(
                        k in body_lower for k in config_markers
                    ):
                        raise InvalidImageError("model rejected image (HTTP 400)") from e
                raise LLMError(f"HTTP {e.code}") from e
            finally:
                e.close()
        except urllib.error.URLError as e:
            if isinstance(e.reason, TimeoutError):
                raise TimeoutError(f"http timeout: {type(e.reason).__name__}") from e
            raise LLMError(f"URLError: {type(e.reason).__name__}") from e
        except (http.client.HTTPException, ConnectionError, OSError, ValueError) as e:
            raise LLMError(type(e).__name__) from e

    try:
        content_text = d["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as e:
        raise LLMError("invalid response payload") from e
    if not isinstance(content_text, str):
        raise LLMError("invalid response payload")

    logging.getLogger("ai").info("model=%s tokens=%s secs=%.1f", model, d.get("usage"), time.time() - t)
    return content_text, d.get("usage", {}), time.time() - t
