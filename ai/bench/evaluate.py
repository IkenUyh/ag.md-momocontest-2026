"""Đo trên ai/testset. Từ gốc repo:

    python ai/bench/evaluate.py [chat] [transfer] [dudoan] [--url https://...] [--limit N]

Không có --url: gọi thẳng code trên máy (model theo ai/.env).
Có --url: gọi API đã deploy, đo đúng độ trễ giám khảo thấy. Hồ sơ script tạo ra được xóa ngay sau mỗi mẫu.
--limit N: N mẫu đầu (trải đều lừa đảo và bình thường) hoặc N hội thoại, để chạy thử.
Ảnh: npm run render -- ai/testset/text ai/testset/images (dudoan tự dựng ảnh).
"""
import argparse
import csv
import json
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "backend")]
TESTSET = ROOT / "ai" / "testset"
FULL = TESTSET / "full"
# shortcut: tin dễ nhầm nhận theo số thứ tự file; thêm cột trong labels.csv nếu bộ test đổi cách đánh số
CONFUSING_FROM = 9

from ai import analyze  # noqa: E402


class Remote:
    """Gọi API đã deploy. Giãn nhịp dưới giới hạn 20 lượt AI mỗi phút của server."""

    def __init__(self, url):
        self.url = url.rstrip("/")
        self.device = str(uuid.uuid4())
        self.lock = threading.Lock()
        self.last = 0.0

    def request(self, method, path, data=None, content_type="application/json"):
        headers = {"X-Device-Id": self.device, "User-Agent": "momo-contest-eval/0.1"}
        if data is not None:
            headers["Content-Type"] = content_type
        req = urllib.request.Request(self.url + path, data, headers, method=method)
        with urllib.request.urlopen(req, timeout=75) as r:
            body = r.read()
        return json.loads(body) if body else None

    def ai_request(self, path, data, content_type="application/json"):
        """Trả (kết quả, giây của lượt thành công). Bị 429 thì chờ rồi gửi lại."""
        for attempt in range(4):
            with self.lock:
                time.sleep(max(0.0, self.last + 3.4 - time.time()))
                self.last = time.time()
            start = time.time()
            try:
                return self.request("POST", path, data, content_type), time.time() - start
            except urllib.error.HTTPError as e:
                if e.code != 429 or attempt == 3:
                    raise
                time.sleep(20)

    def analyze(self, image):
        case = self.request("POST", "/api/cases", json.dumps({"title": "Đo tự động", "channel": "other"}).encode())
        try:
            b = uuid.uuid4().hex
            body = (
                f'--{b}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nimage\r\n'
                f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'
            ).encode() + image + f"\r\n--{b}--\r\n".encode()
            out, secs = self.ai_request(f"/api/cases/{case['id']}/evidence", body, f"multipart/form-data; boundary={b}")
            return out["evidence"]["analysis"], secs
        finally:
            self.request("DELETE", f"/api/cases/{case['id']}")


REMOTE = None


def run_analyze(image):
    """Trả (kết quả hoặc None, giây, lỗi)."""
    start = time.time()
    try:
        if REMOTE:
            out, secs = REMOTE.analyze(image)
            return out, secs, None
        return analyze.analyze_evidence(image_bytes=image), time.time() - start, None
    except (analyze.AIError, urllib.error.URLError, TimeoutError, OSError) as e:
        return None, time.time() - start, f"{type(e).__name__} {getattr(e, 'code', '')}".strip()


def pct(hit, total):
    return f"{hit}/{total} ({100 * hit / total:.0f}%)" if total else "0/0"


def percentile(values, p):
    """Hạng gần nhất, không nội suy."""
    s = sorted(values)
    return s[max(0, -(-len(s) * p // 100) - 1)]


def timing(label, times):
    if times:
        print(f"{label}: p50 {percentile(times, 50):.1f}s, p95 {percentile(times, 95):.1f}s, max {max(times):.1f}s, n={len(times)}")


def one_chat(row):
    image = TESTSET / "images" / Path(row["file"]).with_suffix(".png")
    if not image.exists():
        raise SystemExit("thiếu ảnh, chạy: npm run render -- ai/testset/text ai/testset/images")
    return (row, *run_analyze(image.read_bytes()))


def is_confusing(row):
    return row["nhan"] != "lua" and int(row["file"].split("-")[1].split(".")[0]) >= CONFUSING_FROM


def chat(limit):
    rows = list(csv.DictReader((TESTSET / "labels.csv").open(encoding="utf-8")))
    if limit:
        scam_rows = [r for r in rows if r["nhan"] == "lua"]
        normal_rows = [r for r in rows if r["nhan"] != "lua"]
        rows = [r for pair in zip(scam_rows, normal_rows) for r in pair][:limit]
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(one_chat, rows))
    for r, o, _, e in results:
        got = e if not o else f"{o['risk_level']} {(o['scenario'] or {}).get('id')} bước {(o['current_step'] or {}).get('index')}"
        print(f"  {r['file']}: mong {r['rui_ro']} {r['kich_ban']} {r['buoc']} | được {got}")
    done = [(r, o) for r, o, _, _ in results if o]
    scam = [(r, o) for r, o in done if r["nhan"] == "lua"]
    easy = [o for r, o in done if r["nhan"] != "lua" and not is_confusing(r)]
    hard = [o for r, o in done if is_confusing(r)]
    known = [(r, o) for r, o in scam if r["kich_ban"] != "khac"]
    other = [o for r, o in scam if r["kich_ban"] == "khac"]
    real = sum(r["loai_nguon"] == "that" for r, _ in done)
    flagged = sum((o["risk_level"] != "safe") == (r["nhan"] == "lua") for r, o in done)
    print(f"số mẫu: {len(results)} (thật {real}, tự dựng {len(done) - real}), lỗi gọi: {len(results) - len(done)}")
    print("kết quả từ model dự phòng:", sum(o.get("analysis_source") == "fallback" for _, o in done))
    print("đúng lừa đảo hay bình thường:", pct(flagged, len(done)))
    print("bắt được lừa đảo:", pct(sum(o["risk_level"] != "safe" for _, o in scam), len(scam)))
    print("báo nhầm, tin thường:", pct(sum(o["risk_level"] != "safe" for o in easy), len(easy)))
    print("báo nhầm, tin thường dễ nhầm:", pct(sum(o["risk_level"] != "safe" for o in hard), len(hard)))
    print("đúng kịch bản:", pct(sum((o["scenario"] or {}).get("id") == r["kich_ban"] for r, o in known), len(known)))
    stepped = [(r, o) for r, o in known if r["buoc"]]
    print("đúng bước:", pct(sum(str((o["current_step"] or {}).get("index")) == r["buoc"] for r, o in stepped), len(stepped)))
    print("ngoài thư viện, vẫn phát hiện:", pct(sum(o["risk_level"] != "safe" for o in other), len(other)))
    print("ngoài thư viện, không gán nhầm kịch bản:", pct(sum(o["scenario"] is None for o in other), len(other)))
    print("đúng mức rủi ro:", pct(sum(o["risk_level"] == r["rui_ro"] for r, o in done), len(done)))
    timing("thời gian mỗi ảnh", [s for _, o, s, _ in results if o])


def one_transfer(case):
    turns, times, asked_by_rules = [], [], True
    try:
        if REMOTE:
            out, secs = REMOTE.ai_request("/api/transfers/check", json.dumps({
                "amount": case["amount"], "recipient_name": case["recipient_name"],
                # số ngẫu nhiên: số 0000 1111 2222 nằm trong hồ sơ mẫu nên server luôn ép lên "check"
                "recipient_account": f"9{uuid.uuid4().int % 10**11:011d}", "note": case["note"]}).encode())
            times.append(secs)
            asked_by_rules = out["status"] != "pass"
            while out["status"] == "question":
                answer = case["answers"][min(len(turns), len(case["answers"]) - 1)]
                turns.append(answer)
                out, secs = REMOTE.ai_request(f"/api/transfers/{out['transfer_id']}/answer", json.dumps({"answer": answer}).encode())
                times.append(secs)
            if out["status"] == "pass":
                return case, "safe", 0, times, asked_by_rules
            verdict = out["verdict"]
            if verdict.get("case_id"):
                REMOTE.request("DELETE", f"/api/cases/{verdict['case_id']}")
            return case, verdict["risk_level"], len(turns), times, asked_by_rules

        from app.services.transfer_ai import run_transfer_check

        while True:
            start = time.time()
            out = run_transfer_check(
                amount=case["amount"], recipient_name=case["recipient_name"], recipient_account="0000 1111 2222",
                note=case["note"], rule_reasons=["Số tiền lớn", "Người nhận mới"], qa_history=list(turns),
            )
            times.append(time.time() - start)
            if out["status"] == "verdict":
                return case, out["risk_level"], len(turns), times, True
            turns.append((out["question"], case["answers"][min(len(turns), len(case["answers"]) - 1)]))
    except Exception as e:  # noqa: BLE001
        print(f"  lỗi {case['id']}: {type(e).__name__} {getattr(e, 'code', '')}")
        return case, None, len(turns), times, asked_by_rules


def transfer(limit):
    cases = json.loads((TESTSET / "transfers.json").read_text(encoding="utf-8"))[:limit]
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(one_transfer, cases))
    done = [x for x in results if x[1]]
    for case, risk, asked, _, _ in results:
        if risk is None or (risk != "safe") != case["suspicious"]:
            print(f"  SAI {case['id']} {case['note']}: {risk}, {asked} câu")
    bad = [x for x in done if x[0]["suspicious"]]
    good = [x for x in done if not x[0]["suspicious"]]
    print(f"số tình huống: {len(results)}, lỗi gọi: {len(results) - len(done)}")
    print("phát hiện giao dịch lừa:", pct(sum(x[1] != "safe" for x in bad), len(bad)))
    print("cảnh báo oan giao dịch thường:", pct(sum(x[1] != "safe" for x in good), len(good)))
    if REMOTE:
        print("giao dịch thường bị hỏi (luật cứng của server):", pct(sum(x[4] for x in good), len(good)))
    else:
        print("không đo luật cứng khi chạy trên máy; dùng --url để biết tỷ lệ giao dịch thường bị hỏi")
    if done:
        print(f"số câu hỏi TB: {sum(x[2] for x in done) / len(done):.1f}")
    timing("thời gian mỗi lượt", [t for x in done for t in x[3]])


def render_cuts(names, meta, folder):
    """Cắt mỗi hội thoại ở tin cuối của bước k (trừ bước cuối) và dựng ảnh."""
    cuts = []
    for name in names:
        head, body = (FULL / f"{name}.txt").read_text(encoding="utf-8").split("---\n", 1)
        lines, steps = body.strip().splitlines(), meta[name]["buoc"]
        assert len(lines) == len(steps), f"{name}: {len(lines)} tin nhưng {len(steps)} nhãn bước"
        for k in sorted(set(steps))[:-1]:
            end = max(i for i, s in enumerate(steps) if s == k) + 1
            cut = f"{name}-b{k}"
            (folder / f"{cut}.txt").write_text(head + "---\n" + "\n".join(lines[:end]) + "\n", encoding="utf-8")
            cuts.append((name, k, cut))
    npm = shutil.which("npm") or "npm"
    subprocess.run([npm, "run", "render", "--", str(folder), str(folder)], cwd=ROOT, check=True, capture_output=True)
    return cuts


def dudoan(limit):
    """Dự đoán bước tiếp theo lấy từ thư viện, nên đúng = nhận đúng kịch bản VÀ đúng bước hiện tại k."""
    meta = json.loads((FULL / "steps.json").read_text(encoding="utf-8"))
    names = list(meta)[:limit]
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        cuts = render_cuts(names, meta, folder)
        with ThreadPoolExecutor(3) as pool:
            results = list(pool.map(lambda c: (c, *run_analyze((folder / f"{c[2]}.png").read_bytes())), cuts))
    table = {}
    for (name, k, cut), out, _, err in results:
        scn = meta[name]["kich_ban"]
        got = None if not out else ((out["scenario"] or {}).get("id"), (out["current_step"] or {}).get("index"))
        ok = got == (scn, k)
        if not ok:
            print(f"  SAI {cut}: mong {scn} bước {k} | được {got or err}")
        hit, total, errors = table.get(scn, (0, 0, 0))
        table[scn] = (hit + ok, total + (out is not None), errors + (out is None))
    print("| Kịch bản | Đoán đúng bước tiếp theo | Lỗi gọi |\n|---|---|---|")
    for scn, (hit, total, errors) in sorted(table.items()):
        print(f"| {scn} | {pct(hit, total)} | {errors} |")
    print("tổng:", pct(sum(v[0] for v in table.values()), sum(v[1] for v in table.values())))
    print("lưu ý: con số này đo việc nhận đúng kịch bản và bước, không đo kẻ gian có làm đúng như đoán")
    real = [n for n in names if meta[n]["loai_nguon"] == "that"]
    print("trên mẫu thật, hội thoại đi tới bước đã đoán:", "chưa đo trên mẫu thật" if not real else f"{len(real)} mẫu thật, cần đối chiếu tay")
    timing("thời gian mỗi ảnh", [s for _, o, s, _ in results if o])


def main():
    global REMOTE
    tasks = {"chat": chat, "transfer": transfer, "dudoan": dudoan}
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("tasks", nargs="*", help="chat, transfer, dudoan (bỏ trống là cả ba)")
    p.add_argument("--url", help="link đã deploy")
    p.add_argument("--limit", type=int)
    args = p.parse_args()
    unknown = set(args.tasks) - set(tasks)
    if unknown:
        p.error(f"không có phần đo: {', '.join(unknown)}")
    if args.url:
        REMOTE = Remote(args.url)
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    where = args.url or "trên máy"
    print(f"giờ chạy {time.strftime('%d/%m/%Y %H:%M')}, commit của script {commit}, đo {where}")
    for name in args.tasks or list(tasks):
        print(f"== {name}")
        tasks[name](args.limit)


if __name__ == "__main__":
    main()
