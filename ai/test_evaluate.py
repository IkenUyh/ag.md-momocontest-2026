"""Kiểm tra không gọi mạng: python ai/test_evaluate.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "bench"))
import evaluate  # noqa: E402

assert evaluate.percentile([5, 1, 3, 2, 4], 50) == 3
assert evaluate.percentile(list(range(1, 21)), 95) == 19
assert evaluate.percentile([7], 95) == 7
assert evaluate.is_confusing({"nhan": "binh_thuong", "file": "thuong-009.txt"})
assert not evaluate.is_confusing({"nhan": "binh_thuong", "file": "thuong-008.txt"})
assert not evaluate.is_confusing({"nhan": "lua", "file": "lua-020.txt"})

meta = json.loads((evaluate.FULL / "steps.json").read_text(encoding="utf-8"))
assert len(meta) == 14
for name, m in meta.items():
    body = (evaluate.FULL / f"{name}.txt").read_text(encoding="utf-8").split("---\n", 1)[1]
    assert len(body.strip().splitlines()) == len(m["buoc"]), name
    assert m["buoc"] == sorted(m["buoc"]) and m["kich_ban"] in evaluate.analyze.SCENARIOS, name
print("ok")
