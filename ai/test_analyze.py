"""Kiểm tra không gọi mạng: python ai/test_analyze.py"""
import json
from pathlib import Path

import analyze

example = json.loads((Path(__file__).parent / "schemas/examples/analyze_evidence.cong-an.json").read_text(encoding="utf-8"))
example["current_step"]["name"] = "tên model tự bịa"

replies = iter(["không phải JSON", "```json\n" + json.dumps(example) + "\n```"])
analyze.chat = lambda *a, **k: (next(replies), {}, 0)
out = analyze.analyze_evidence(text="xin chào")
assert out["current_step"] == {"index": 4, "total": 5, "name": "Yêu cầu cài app, cung cấp thông tin"}

analyze.PLANNED["kich-ban-du-kien"] = "Kịch bản dự kiến"
planned = {**example, "scenario": {"id": "kich-ban-du-kien", "name": "x", "confidence": 0.5}, "current_step": {"index": 1, "total": None, "name": None}}
analyze.chat = lambda *a, **k: (json.dumps(planned), {}, 0)
assert analyze.analyze_evidence(text="x")["current_step"] is None
analyze.PLANNED.pop("kich-ban-du-kien", None)

analyze.chat = lambda *a, **k: ("{}", {}, 0)
try:
    analyze.analyze_evidence(text="x")
    raise SystemExit("phải ném AIError")
except analyze.AIError:
    pass


def slow(*a, **k):
    raise TimeoutError


analyze.chat = slow
try:
    analyze.analyze_evidence(text="x")
    raise SystemExit("phải ném AITimeout")
except analyze.AITimeout:
    pass

try:
    analyze.analyze_evidence(text="  ")
    raise SystemExit("phải ném ValueError")
except ValueError:
    pass
print("ok")
