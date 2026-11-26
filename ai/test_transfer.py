"""Kiểm tra không gọi mạng: python ai/test_transfer.py"""
import json

import analyze
from transfer import transfer_check


def reply(obj):
    analyze.chat = lambda *a, **k: (json.dumps(obj), {}, 0)


def fails(**kwargs):
    try:
        transfer_check(1, "A", **kwargs)
    except analyze.AIError:
        return True
    return False


question = {"status": "question", "question_number": 9, "question": "Ai?", "suggested_answers": ["a", "b"]}
verdict = {"status": "verdict", "risk_level": "danger", "scenario": {"id": "trung-thuong", "name": "x", "confidence": 0.5},
           "explanation": "e", "request_screenshot": False}

reply(question)
assert transfer_check(1, "A")["question_number"] == 1
assert fails(answered_turns=[("q", "a")] * 3), "sau 3 câu không được hỏi nữa"

reply(verdict)
assert fails(), "lượt đầu phải là câu hỏi"
out = transfer_check(1, "A", answered_turns=[("q", "a")])
assert out["request_screenshot"] is True and out["scenario"]["name"] == "Trúng thưởng"
assert transfer_check(1, "A", answered_turns=[("q", "a")], case_summary="có")["request_screenshot"] is False
print("ok")
