"""Kiểm tra không gọi mạng: python ai/test_llm.py"""
import os
import sys
from botocore.exceptions import ClientError, ReadTimeoutError

import llm

seen = {}


class FakeBedrockClient:
    def __init__(self, mode="ok"):
        self.mode = mode

    def converse(self, **kwargs):
        seen["converse_kwargs"] = kwargs
        if self.mode == "timeout":
            raise ReadTimeoutError(endpoint_url="https://bedrock-runtime.us-east-1.amazonaws.com")
        if self.mode == "client_error":
            raise ClientError({"Error": {"Code": "AccessDeniedException", "Message": "denied"}}, "Converse")
        return {
            "output": {"message": {"content": [{"reasoningContent": {}}, {"text": "xin chào"}]}},
            "usage": {"inputTokens": 3, "outputTokens": 2, "totalTokens": 5},
        }


def fake_client_factory(mode="ok"):
    def _make(region, timeout):
        seen["region"] = region
        seen["timeout"] = timeout
        return FakeBedrockClient(mode=mode)

    return _make


# 1. Bedrock dùng botocore SigV4 (không cần AWS_BEARER_TOKEN_BEDROCK), nhận raw bytes
os.environ.pop("AWS_BEARER_TOKEN_BEDROCK", None)
os.environ["AWS_REGION"] = "us-east-1"
llm._bedrock_client = fake_client_factory("ok")
text, usage, _ = llm.chat("hỏi", b"\x89PNG....", model="bedrock:us.amazon.nova-pro-v1:0")
assert text == "xin chào" and usage == {"prompt_tokens": 3, "completion_tokens": 2, "total_tokens": 5}
assert seen["region"] == "us-east-1"
kw = seen["converse_kwargs"]
assert kw["modelId"] == "us.amazon.nova-pro-v1:0"
img_block = kw["messages"][0]["content"][0]["image"]
assert img_block["format"] == "png"
assert img_block["source"]["bytes"] == b"\x89PNG...."

# 2. Bedrock timeout -> TimeoutError; ClientError -> LLMError
llm._bedrock_client = fake_client_factory("timeout")
try:
    llm.chat("hỏi", model="bedrock:us.amazon.nova-pro-v1:0")
    raise SystemExit("phải ném TimeoutError")
except TimeoutError:
    pass

llm._bedrock_client = fake_client_factory("client_error")
try:
    llm.chat("hỏi", model="bedrock:us.amazon.nova-pro-v1:0")
    raise SystemExit("phải ném LLMError")
except llm.LLMError:
    pass

# 3. LLM_BASE_URL sai định dạng -> LLMError
os.environ["LLM_BASE_URL"] = "khong-phai-url"
os.environ["LLM_API_KEY"] = "test-key"
try:
    llm.chat("hỏi", model="ag/gemini-3.8-flash-low")
    raise SystemExit("phải ném LLMError")
except llm.LLMError:
    pass

# 4. Ghép URL cho proxy gốc và endpoint chính hãng OpenAI/Gemini
assert llm._chat_completions_url("https://trammay.xyz") == "https://trammay.xyz/v1/chat/completions"
assert llm._chat_completions_url("https://trammay.xyz/") == "https://trammay.xyz/v1/chat/completions"
assert (
    llm._chat_completions_url("https://generativelanguage.googleapis.com/v1beta/openai")
    == "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
)
assert llm._chat_completions_url("https://api.openai.com/v1") == "https://api.openai.com/v1/chat/completions"

# 5. HTTP 521/522 (Cloudflare HTML) và URLError(TimeoutError) trong _chat_raw
import io  # noqa: E402
import urllib.error  # noqa: E402
import urllib.request  # noqa: E402

orig_urlopen = urllib.request.urlopen
os.environ["LLM_BASE_URL"] = "https://trammay.xyz"
os.environ["LLM_API_KEY"] = "test-key"
try:
    for code in (521, 522):
        def _http_err(req, timeout=0, _code=code):
            raise urllib.error.HTTPError(
                req.full_url, _code, "Cloudflare Error", {}, io.BytesIO(b"<html>secret html</html>")
            )

        urllib.request.urlopen = _http_err
        try:
            llm.chat("hỏi", model="ag/gemini-3.8-flash-low")
            raise SystemExit(f"phải ném LLMError cho HTTP {code}")
        except llm.LLMError as exc:
            assert f"HTTP {code}" in str(exc)
            assert "secret html" not in str(exc)

    urllib.request.urlopen = lambda *_a, **_k: (_ for _ in ()).throw(
        urllib.error.URLError(TimeoutError("timed out"))
    )
    try:
        llm.chat("hỏi", model="ag/gemini-3.8-flash-low")
        raise SystemExit("phải ném TimeoutError cho URLError(TimeoutError)")
    except TimeoutError:
        pass
finally:
    urllib.request.urlopen = orig_urlopen

print("ok")

sys.path.insert(0, "ai/bench")
from compare import fabricated, invented_details  # noqa: E402

assert fabricated(["Không được NÓI với ai!", "câu bịa"], "other: không được nói\nvới ai") == 1
assert invented_details("chuyển vào 0000 1111 2222 và 9999 8888", "stk 0000 1111 2222") == ["99998888"]
print("compare ok")
