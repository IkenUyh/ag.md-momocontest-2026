"""Chạy bộ test trong ai/testset và in số đo. Từ gốc repo: python ai/bench/evaluate.py [chat|transfer]

Chat: dùng ảnh trong ai/testset/images nếu có, không thì dùng thẳng chữ.
Chuyển tiền: gọi đúng hàm backend đang chạy. Không đo luật cứng (tỷ lệ hỏi oan của luật đo riêng ở backend).
"""
import csv
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "backend")]
TESTSET = ROOT / "ai" / "testset"

from ai import analyze  # noqa: E402


def one_chat(row):
    image = TESTSET / "images" / Path(row["file"]).with_suffix(".png")
    start = time.time()
    try:
        if image.exists():
            out = analyze.analyze_evidence(image_bytes=image.read_bytes())
        else:
            out = analyze.analyze_evidence(text=(TESTSET / "text" / row["file"]).read_text(encoding="utf-8"))
    except analyze.AIError as e:
        return row, None, time.time() - start, str(e)
    return row, out, time.time() - start, None


def pct(hit, total):
    return f"{hit}/{total} ({100 * hit / total:.0f}%)" if total else "0/0"


def chat():
    rows = list(csv.DictReader((TESTSET / "labels.csv").open(encoding="utf-8")))
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(one_chat, rows))
    done = [(r, o, s) for r, o, s, e in results if o]
    scam = [(r, o) for r, o, _ in done if r["nhan"] == "lua"]
    normal = [o for r, o, _ in done if r["nhan"] != "lua"]
    scn = [(r, (o["scenario"] or {}).get("id"), (o["current_step"] or {}).get("index")) for r, o in scam if r["kich_ban"] != "khac"]
    other = [o for r, o in scam if r["kich_ban"] == "khac"]
    for r, o, e in [(r, o, e) for r, o, _, e in results]:
        got = (e or "") if not o else f"{o['risk_level']} {(o['scenario'] or {}).get('id')} bước {(o['current_step'] or {}).get('index')}"
        print(f"  {r['file']}: mong {r['rui_ro']} {r['kich_ban']} {r['buoc']} | được {got}")
    print("lỗi gọi:", len(results) - len(done))
    print("phát hiện lừa đảo:", pct(sum(o["risk_level"] != "safe" for _, o in scam), len(scam)))
    print("báo nhầm tin thường:", pct(sum(o["risk_level"] != "safe" for o in normal), len(normal)))
    print("đúng kịch bản:", pct(sum(i == r["kich_ban"] for r, i, _ in scn), len(scn)))
    print("đúng bước:", pct(sum(str(s) == r["buoc"] for r, _, s in scn), len(scn)))
    print("ngoài thư viện, vẫn phát hiện:", pct(sum(o["risk_level"] != "safe" for o in other), len(other)))
    print("ngoài thư viện, không gán nhầm kịch bản:", pct(sum(o["scenario"] is None for o in other), len(other)))
    print("đúng mức rủi ro:", pct(sum(o["risk_level"] == r["rui_ro"] for r, o, _ in done), len(done)))
    times = sorted(s for _, _, s in done)
    if times:
        print(f"thời gian: trung vị {times[len(times) // 2]:.1f}s, max {times[-1]:.1f}s")


def one_transfer(case):
    from app.services.transfer_ai import run_transfer_check

    turns, times = [], []
    try:
        while True:
            start = time.time()
            out = run_transfer_check(
                amount=case["amount"], recipient_name=case["recipient_name"], recipient_account="0000 1111 2222",
                note=case["note"], rule_reasons=["Số tiền lớn", "Người nhận mới"], qa_history=list(turns),
            )
            times.append(time.time() - start)
            if out["status"] == "verdict":
                return case, out["risk_level"], len(turns), times
            turns.append((out["question"], case["answers"][min(len(turns), len(case["answers"]) - 1)]))
    except Exception as e:  # noqa: BLE001
        print(f"  lỗi {case['id']}: {type(e).__name__} {getattr(e, 'code', '')}")
        return case, None, len(turns), times


def transfer():
    cases = json.loads((TESTSET / "transfers.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(one_transfer, cases))
    done = [x for x in results if x[1]]
    for case, risk, asked, _ in results:
        if risk is None or (risk != "safe") != case["suspicious"]:
            print(f"  SAI {case['id']} {case['note']}: {risk}, {asked} câu")
    bad = [x for x in done if x[0]["suspicious"]]
    good = [x for x in done if not x[0]["suspicious"]]
    times = sorted(t for x in done for t in x[3])
    print("lỗi gọi:", len(results) - len(done))
    print("phát hiện giao dịch lừa:", pct(sum(x[1] != "safe" for x in bad), len(bad)))
    print("cảnh báo oan giao dịch thường:", pct(sum(x[1] != "safe" for x in good), len(good)))
    if times:
        print(f"số câu hỏi TB: {sum(x[2] for x in done) / len(done):.1f}")
        print(f"thời gian mỗi lượt: trung vị {times[len(times) // 2]:.1f}s, max {times[-1]:.1f}s")


if __name__ == "__main__":
    for name in sys.argv[1:] or ["chat", "transfer"]:
        print(f"== {name}")
        {"chat": chat, "transfer": transfer}[name]()
