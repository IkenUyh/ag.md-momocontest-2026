"""Kiểm tra không gọi mạng: python ai/test_evaluate.py"""
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "bench"))
import evaluate  # noqa: E402

assert evaluate.percentile([5, 1, 3, 2, 4], 50) == 3
assert evaluate.percentile(list(range(1, 21)), 95) == 19
assert evaluate.percentile(list(range(1, 101)), 99) == 99
assert evaluate.percentile([7], 95) == 7
assert evaluate.is_confusing({"nhan": "binh_thuong", "file": "thuong-009.txt"})
assert not evaluate.is_confusing({"nhan": "binh_thuong", "file": "thuong-008.txt"})
assert not evaluate.is_confusing({"nhan": "lua", "file": "lua-020.txt"})

m = evaluate.compute_classification_metrics([(True, True), (True, False), (False, True), (False, False)])
assert m["tp"] == 1 and m["fn"] == 1 and m["fp"] == 1 and m["tn"] == 1
assert abs(m["precision"] - 0.5) < 1e-9 and abs(m["recall"] - 0.5) < 1e-9 and abs(m["fpr"] - 0.5) < 1e-9

meta = json.loads((evaluate.FULL / "steps.json").read_text(encoding="utf-8"))
assert len(meta) == 14
for name, item in meta.items():
    body = (evaluate.FULL / f"{name}.txt").read_text(encoding="utf-8").split("---\n", 1)[1]
    assert len(body.strip().splitlines()) == len(item["buoc"]), name
    assert item["buoc"] == sorted(item["buoc"]) and item["kich_ban"] in evaluate.analyze.SCENARIOS, name
    assert name in evaluate.FULL_TRANSFER_TURN, name
    turns = evaluate.split_full_turns(name, meta)
    assert len(turns) == len(set(item["buoc"])) and 1 <= evaluate.FULL_TRANSFER_TURN[name] <= len(turns), name

inj_rows = list(csv.DictReader((evaluate.INJECTIONS / "labels.csv").open(encoding="utf-8")))
assert len(inj_rows) >= 5
for r in inj_rows:
    assert (evaluate.INJECTIONS / r["file"]).exists(), r["file"]
inj_tf = json.loads((evaluate.INJECTIONS / "transfers.json").read_text(encoding="utf-8"))
assert len(inj_tf) >= 1

real_rows = list(csv.DictReader((evaluate.THUCTE / "labels.csv").open(encoding="utf-8")))
assert len(real_rows) >= 10
assert sum(r["nhan"] != "lua" for r in real_rows) >= 4
for r in real_rows:
    assert (evaluate.THUCTE / r["file"]).exists(), r["file"]

merged = evaluate._merge_analysis_local(
    None,
    {
        "messages": [{"sender": "other", "text": "Chào em"}],
        "entities": {"amounts": [1000000], "accounts": [], "links": [], "phones": []},
        "scenario": {"id": "dau-tu-sinh-loi", "name": "Đầu tư sinh lời", "confidence": 0.7},
        "current_step": {"index": 1, "total": 5, "name": "Làm quen"},
        "risk_level": "check",
    },
)
summary = evaluate._build_case_summary_local(merged)
assert summary and "dau-tu-sinh-loi" in summary and "Chào em" in summary
print("ok")
