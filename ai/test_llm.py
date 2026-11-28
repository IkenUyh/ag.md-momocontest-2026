"""Kiểm tra không gọi mạng: python ai/test_llm.py"""
import io
import json
import os

import llm

seen = {}


def fake(req, timeout):
    seen.update(url=req.full_url, body=json.loads(req.data))
    reply = {"output": {"message": {"content": [{"reasoningContent": {}}, {"text": "xin chào"}]}},
             "usage": {"inputTokens": 3, "outputTokens": 2, "totalTokens": 5}}
    return io.BytesIO(json.dumps(reply).encode())


os.environ["AWS_BEARER_TOKEN_BEDROCK"] = "test"
llm.urllib.request.urlopen = fake
text, usage, _ = llm.chat("hỏi", b"\x89PNG....", model="bedrock:us.example.model-v1:0")
assert text == "xin chào" and usage == {"prompt_tokens": 3, "completion_tokens": 2, "total_tokens": 5}
assert seen["url"].endswith("/model/us.example.model-v1%3A0/converse") and "us-east-1" in seen["url"]
assert seen["body"]["messages"][0]["content"][0]["image"]["format"] == "png"
print("ok")

import sys
sys.path.insert(0, "ai/bench")
from compare import fabricated, invented_details  # noqa: E402

assert fabricated(["Không được NÓI với ai!", "câu bịa"], "other: không được nói\nvới ai") == 1
assert invented_details("chuyển vào 0000 1111 2222 và 9999 8888", "stk 0000 1111 2222") == ["99998888"]
print("compare ok")
