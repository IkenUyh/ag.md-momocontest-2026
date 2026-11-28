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
assert out["next_step_prediction"].startswith("Đòi chuyển tiền vào tài khoản tạm giữ. Ví dụ")

last_step = {**example, "current_step": {"index": 5, "total": 5, "name": "x"}}
analyze.chat = lambda *a, **k: (json.dumps(last_step), {}, 0)
assert analyze.analyze_evidence(text="x")["next_step_prediction"].startswith("Đây là bước cuối")

no_scenario = {**example, "scenario": None, "current_step": {"index": 1, "total": None, "name": None}}
analyze.chat = lambda *a, **k: (json.dumps(no_scenario), {}, 0)
out = analyze.analyze_evidence(text="x")
assert out["current_step"] is None and out["next_step_prediction"] is None

unknown = {**example, "scenario": {"id": "ma-tu-dat", "name": "x", "confidence": 0.5}}
analyze.chat = lambda *a, **k: (json.dumps(unknown), {}, 0)
out = analyze.analyze_evidence(text="x")
assert out["scenario"] is None and out["current_step"] is None and out["risk_level"] == "danger"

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
