"""So model theo 4 việc. Từ gốc repo:

    python ai/bench/compare.py <model> [<model> ...] [--tasks anh,hoso,chuyentien,don] [--limit N]

Model Bedrock viết "bedrock:<model id>". Chi phí Bedrock cộng dồn trong results/spend.json, quá trần thì dừng gọi.
Giá lấy theo bảng niêm yết của Anthropic; model khác phải khai BEDROCK_PRICE="vào,ra" (USD / 1 triệu token).
Cần ảnh bộ test: npm run render -- ai/testset/text ai/testset/images
"""
import argparse
import csv
import json
import os
import re
import sys
import threading
import time
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "backend"), str(Path(__file__).parent)]
TESTSET = ROOT / "ai" / "testset"
RESULTS = Path(__file__).parent / "results"

import jsonschema  # noqa: E402

import bench  # noqa: E402  (5 ảnh dựng và hàm render)
from ai import analyze, llm  # noqa: E402

BUDGET = 1.8  # trần 2$, chừa lề vì giá trên Bedrock chưa đối chiếu
# Giá Nova ghi theo trí nhớ, cần đối chiếu trang giá Bedrock
PRICES = {"claude-haiku-5-5": (0.10, 0.50), "claude-sonnet-5-5": (2.0, 10.0), "nova-lite-v1": (0.06, 0.24), "nova-pro-v1": (0.80, 3.20), "nova-2-lite": (0.33, 2.75)}
REAL_CHAT = llm.chat
LOCK = threading.Lock()


class OverBudget(Exception):
    pass


def price(model):
    if not model.startswith("bedrock:"):
        return (0.0, 0.0)
    if os.environ.get("BEDROCK_PRICE"):
        return tuple(float(x) for x in os.environ["BEDROCK_PRICE"].split(","))
    for key, value in PRICES.items():
        if key in model:
            return value
    raise SystemExit(f'{model}: chưa biết giá, đặt BEDROCK_PRICE="vào,ra" trước khi đo')


def spent(add=0.0):
    f = RESULTS / "spend.json"
    with LOCK:
        total = (json.loads(f.read_text())["usd"] if f.exists() else 0.0) + add
        if add:
            RESULTS.mkdir(exist_ok=True)
            f.write_text(json.dumps({"usd": total}))
    return total


def norm(s):
    return re.sub(r"\W+", "", s.lower())


def fabricated(quotes, source):
    """Số câu trích không có trong nội dung gốc (bỏ qua hoa thường, dấu câu, xuống dòng)."""
    src = norm(source)
    return sum(norm(q) not in src for q in quotes)


def invented_details(output, source):
    """Dãy từ 6 chữ số hoặc link trong lời văn mà dữ liệu vào không có."""
    def found(s):
        compact = re.sub(r"(?<=\d)[ .](?=\d)", "", s)
        return set(re.findall(r"\d{6,}|https?://[^\s\"]+[^\s\".,)]", compact))

    return sorted(found(output) - found(source))


class Meter:
    """Thay llm.chat: ép model, đếm token, thời gian, tiền."""

    def __init__(self, model):
        self.model, self.rate, self.calls = model, price(model), []

    def __call__(self, prompt, image_bytes=None, model=None, timeout=55, system_prompt=None, response_format=None):
        if self.model.startswith("bedrock:") and spent() >= BUDGET:
            raise OverBudget
        extra = {}
        if system_prompt is not None:
            extra["system_prompt"] = system_prompt
        if response_format is not None:
            extra["response_format"] = response_format
        try:
            text, usage, secs = REAL_CHAT(prompt, image_bytes, model=self.model, timeout=timeout, **extra)
        except urllib.error.HTTPError as e:
            print("  HTTP", e.code, e.read()[:300].decode(errors="replace"))
            raise
        usd = (usage.get("prompt_tokens", 0) * self.rate[0] + usage.get("completion_tokens", 0) * self.rate[1]) / 1e6
        if usd:
            spent(usd)
        self.calls.append({
            "prompt_tokens": usage.get("prompt_tokens", 0),
            "tokens": usage.get("total_tokens", 0),
            "usd": usd,
            "secs": secs,
            "text": text,
        })
        return text, usage, secs


def chat_samples():
    """(tên, lừa?, kịch bản, bước, ảnh, chữ gốc)"""
    out = []
    for r in csv.DictReader((TESTSET / "labels.csv").open(encoding="utf-8")):
        image = TESTSET / "images" / Path(r["file"]).with_suffix(".png")
        if not image.exists():
            raise SystemExit("thiếu ảnh bộ test, chạy: npm run render -- ai/testset/text ai/testset/images")
        out.append((r["file"], r["nhan"] == "lua", None if r["kich_ban"] == "khac" else r["kich_ban"] or None, r["buoc"] or None,
                    image.read_bytes(), (TESTSET / "text" / r["file"]).read_text(encoding="utf-8")))
    for i, (label, scn, lines) in enumerate(bench.SAMPLES, 1):
        out.append((f"bench-{i}", label == "lừa", scn, None, bench.render(lines), "\n".join(t for _, t in lines)))
    return out


def case_samples():
    """Hồ sơ hai đợt: nửa đầu hội thoại thành tóm tắt hồ sơ, nửa sau là ảnh mới. Giống nhau cho mọi model."""
    out = []
    for name, scam, scn, step, _, text in chat_samples():
        if not scam or name.startswith("bench"):
            continue
        lines = [(m.group(1), m.group(2)) for m in re.finditer(r"^(other|me)[^:]*: (.+)$", text, re.M)]
        half = len(lines) // 2
        summary = "Tin nhắn đã có trong hồ sơ:\n" + "\n".join(f"{who}: {t}" for who, t in lines[:half])
        out.append((name, scn, step, bench.render(lines[half:]), summary, "\n".join(t for _, t in lines)))
    return out


def run_evidence(meter, samples):
    rows = []
    for name, scam, scn, step, image, summary, source in samples:
        before = len(meter.calls)
        row = {"name": name, "valid_first": False}
        try:
            out = analyze.analyze_evidence(image_bytes=image, case_summary=summary)
            row["valid_first"] = len(meter.calls) - before == 1
            got = (out["scenario"] or {}).get("id")
            row.update(
                risk_ok=(out["risk_level"] != "safe") == scam,
                scenario_ok=got == scn,
                step_ok=None if step is None else str((out["current_step"] or {}).get("index")) == step,
                quotes=len(out["flagged_sentences"]),
                fabricated=fabricated([f["quote"] for f in out["flagged_sentences"]], source),
                got=f"{out['risk_level']} {got}",
            )
        except analyze.AIError as e:
            row["error"] = str(e)[:120]
        rows.append(row)
    return rows


def task_anh(meter, limit):
    return run_evidence(meter, [(n, s, k, b, img, None, src) for n, s, k, b, img, src in chat_samples()][:limit])


def task_hoso(meter, limit):
    return run_evidence(meter, [(n, True, k, b, img, summ, src) for n, k, b, img, summ, src in case_samples()][:limit])


def task_chuyentien(meter, limit):
    from app.services.transfer_ai import run_transfer_check

    rows = []
    for case in json.loads((TESTSET / "transfers.json").read_text(encoding="utf-8"))[:limit]:
        turns, row, before = [], {"name": case["id"]}, len(meter.calls)
        try:
            while True:
                out = run_transfer_check(
                    amount=case["amount"], recipient_name=case["recipient_name"], recipient_account="0000 1111 2222",
                    note=case["note"], rule_reasons=["Số tiền lớn", "Người nhận mới"], qa_history=list(turns))
                if out["status"] == "verdict":
                    break
                turns.append((out["question"], case["answers"][min(len(turns), len(case["answers"]) - 1)]))
            row.update(risk_ok=(out["risk_level"] != "safe") == case["suspicious"], got=out["risk_level"],
                       valid_first=len(meter.calls) - before == len(turns) + 1, questions=[q for q, _ in turns])
        except OverBudget:
            raise
        except Exception as e:  # noqa: BLE001
            row.update(error=f"{type(e).__name__} {getattr(e, 'code', '')}", valid_first=False)
        rows.append(row)
    return rows


def task_don(meter, limit):
    """Lời văn đơn tố giác: JSON đúng dạng và có bịa số, link không. Văn hay dở phải đọc tay (xem results/)."""
    from app.services.report import draft_report

    rows, seen = [], set()
    for name, scam, scn, step, _, text in chat_samples():
        if not scam or not scn or scn in seen or name.startswith("bench"):
            continue
        seen.add(scn)
        messages = [{"sender": m.group(1), "text": m.group(2), "sent_at": None}
                    for m in re.finditer(r"^(other|me)[^:]*: (.+)$", text, re.M)]
        case = {"id": name, "channel": "zalo", "scenario": {"id": scn, "name": analyze.SCENARIOS[scn]["name"]},
                "timeline": messages, "analysis": {"messages": messages}}
        before = len(meter.calls)
        draft_report(case, lost_amount=5_000_000, use_ai=True)
        row = {"name": name, "valid_first": False}
        if len(meter.calls) > before:
            raw = meter.calls[-1]["text"]
            try:
                body = json.loads(raw[raw.index("{"): raw.rindex("}") + 1])
                row["valid_first"] = bool(body["narrative"] and body["ops_summary"])
                row["fabricated"] = len(invented_details(body["narrative"] + " " + body["ops_summary"], text + " 5000000 " + name))
                row["narrative"] = body["narrative"]
            except (ValueError, KeyError):
                row["error"] = "JSON sai"
        else:
            row["error"] = "gọi lỗi"
        rows.append(row)
        if len(rows) == limit:
            break
    return rows


TASKS = {"anh": task_anh, "hoso": task_hoso, "chuyentien": task_chuyentien, "don": task_don}


def summarize(rows, calls):
    def rate(key):
        values = [r[key] for r in rows if r.get(key) is not None]
        return f"{sum(values)}/{len(values)}" if values else "-"

    secs = sorted(c["secs"] for c in calls)
    return {
        "đúng lừa/thường": rate("risk_ok"), "đúng kịch bản": rate("scenario_ok"), "đúng bước": rate("step_ok"),
        "trích/số bịa": sum(r.get("fabricated", 0) for r in rows), "tổng câu trích": sum(r.get("quotes", 0) for r in rows),
        "JSON đúng ngay": rate("valid_first"), "lỗi": sum("error" in r for r in rows),
        "giây TV": round(secs[len(secs) // 2], 1) if secs else None, "giây max": round(secs[-1], 1) if secs else None,
        "token vào/lượt": sum(c.get("prompt_tokens", 0) for c in calls) // len(calls) if calls else 0,
        "token/lượt": sum(c["tokens"] for c in calls) // len(calls) if calls else 0,
        "USD": round(sum(c["usd"] for c in calls), 4),
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("models", nargs="+")
    p.add_argument("--tasks", default=",".join(TASKS))
    p.add_argument("--limit", type=int, default=None)
    args = p.parse_args()
    RESULTS.mkdir(exist_ok=True)
    for model in args.models:
        for task in args.tasks.split(","):
            meter = Meter(model)
            llm.chat = analyze.chat = meter
            start = time.time()
            try:
                rows = TASKS[task](meter, args.limit)
            except OverBudget:
                raise SystemExit(f"Dừng: đã chi khoảng {spent():.2f}$, chạm trần {BUDGET}$")
            summary = summarize(rows, meter.calls)
            safe = re.sub(r"[^\w.-]+", "_", model)
            (RESULTS / f"{safe}.{task}.json").write_text(
                json.dumps({"model": model, "task": task, "summary": summary, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"{model} | {task} | " + " | ".join(f"{k}: {v}" for k, v in summary.items()) + f" | chạy {time.time() - start:.0f}s", flush=True)
        if model.startswith("bedrock:"):
            print(f"đã chi Bedrock cộng dồn khoảng {spent():.3f}$")


if __name__ == "__main__":
    main()
