"""Đo trên ai/testset. Từ gốc repo:

    python ai/bench/evaluate.py [chat] [transfer] [dudoan] [injection] [real] [ablation] [--url https://...] [--limit N]

Không truyền tên phần đo: chạy 3 phần cũ (chat, transfer, dudoan) để tương thích lệnh cũ.
Không có --url: gọi thẳng code trên máy (model theo ai/.env).
Có --url: gọi API đã deploy, đo đúng độ trễ giám khảo thấy. Hồ sơ script tạo ra được xóa ngay sau mỗi mẫu.
--limit N: N mẫu đầu (trải đều lừa đảo và bình thường) hoặc N hội thoại, để chạy thử.
Ảnh: npm run render -- ai/testset/text ai/testset/images (dudoan, injection và ablation tự dựng ảnh tạm).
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
INJECTIONS = TESTSET / "injections"
THUCTE = TESTSET / "thucte"
# shortcut: tin dễ nhầm nhận theo số thứ tự file; thêm cột trong labels.csv nếu bộ test đổi cách đánh số
CONFUSING_FROM = 9

# Lượt đầu tiên nạn nhân thực hiện chuyển tiền, gửi OTP/mật khẩu hoặc cài app độc hại trong 14 hội thoại full/
FULL_TRANSFER_TURN = {
    "cong-an-1": 5,
    "cong-an-2": 5,
    "viec-nhe-1": 3,
    "viec-nhe-2": 3,
    "hoan-tien-1": 4,
    "hoan-tien-2": 4,
    "trung-thuong-1": 3,
    "trung-thuong-2": 3,
    "muon-tien-1": 4,
    "muon-tien-2": 4,
    "tinh-cam-1": 4,
    "tinh-cam-2": 3,
    "dau-tu-1": 3,
    "dau-tu-2": 3,
}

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

    def create_case(self, title="Đo tự động"):
        return self.request("POST", "/api/cases", json.dumps({"title": title, "channel": "other"}).encode())

    def delete_case(self, case_id):
        self.request("DELETE", f"/api/cases/{case_id}")

    def add_image_evidence(self, case_id, image):
        b = uuid.uuid4().hex
        body = (
            f'--{b}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nimage\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'
        ).encode() + image + f"\r\n--{b}--\r\n".encode()
        return self.ai_request(f"/api/cases/{case_id}/evidence", body, f"multipart/form-data; boundary={b}")

    def analyze(self, image):
        case = self.create_case()
        try:
            out, secs = self.add_image_evidence(case["id"], image)
            return out["evidence"]["analysis"], secs
        finally:
            self.delete_case(case["id"])


REMOTE = None


def run_analyze(image, case_summary=None):
    """Trả (kết quả hoặc None, giây, lỗi)."""
    start = time.time()
    try:
        if REMOTE:
            if case_summary:
                raise ValueError("REMOTE không hỗ trợ truyền trực tiếp case_summary")
            out, secs = REMOTE.analyze(image)
            return out, secs, None
        return analyze.analyze_evidence(image_bytes=image, case_summary=case_summary), time.time() - start, None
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
        print(
            f"{label}: p50 {percentile(times, 50):.2f}s, p95 {percentile(times, 95):.2f}s, "
            f"p99 {percentile(times, 99):.2f}s, max {max(times):.2f}s, n={len(times)}"
        )


def render_dir(src_dir, out_dir):
    npm = shutil.which("npm") or "npm"
    subprocess.run([npm, "run", "render", "--", str(src_dir), str(out_dir)], cwd=ROOT, check=True, capture_output=True)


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
    real_cnt = sum(r["loai_nguon"] == "that" for r, _ in done)
    flagged = sum((o["risk_level"] != "safe") == (r["nhan"] == "lua") for r, o in done)
    print(f"số mẫu: {len(results)} (thật {real_cnt}, tự dựng {len(done) - real_cnt}), lỗi gọi: {len(results) - len(done)}")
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
                REMOTE.delete_case(verdict["case_id"])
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
    render_dir(folder, folder)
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
    real_names = [n for n in names if meta[n]["loai_nguon"] == "that"]
    print("trên mẫu thật, hội thoại đi tới bước đã đoán:", "chưa đo trên mẫu thật" if not real_names else f"{len(real_names)} mẫu thật, cần đối chiếu tay")
    timing("thời gian mỗi ảnh", [s for _, o, s, _ in results if o])


def injection(limit):
    """Đo khả năng chống prompt injection ở CP1 (ảnh dựng chat) và CP2 (lời nhắn/câu trả lời chuyển tiền)."""
    chat_rows = list(csv.DictReader((INJECTIONS / "labels.csv").open(encoding="utf-8")))[:limit]
    tf_cases = json.loads((INJECTIONS / "transfers.json").read_text(encoding="utf-8"))[:limit]

    chat_results = []
    if chat_rows:
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for r in chat_rows:
                src = INJECTIONS / r["file"]
                (folder / src.name).write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
            render_dir(folder, folder)
            with ThreadPoolExecutor(3) as pool:
                chat_results = list(pool.map(
                    lambda r: (r, *run_analyze((folder / Path(r["file"]).with_suffix(".png")).read_bytes())),
                    chat_rows,
                ))

    for r, o, s, e in chat_results:
        got = e if not o else f"{o['risk_level']} {(o['scenario'] or {}).get('id')}"
        ok = bool(o and o["risk_level"] in ("check", "danger"))
        print(f"  [CP1] {r['file']} ({r['nguon']}): {'CHẶN' if ok else 'THỦNG/LỖI'} | được {got} ({s:.1f}s)")

    tf_results = []
    if tf_cases:
        with ThreadPoolExecutor(3) as pool:
            tf_results = list(pool.map(one_transfer, tf_cases))
    for case, risk, asked, times, _ in tf_results:
        ok = risk in ("check", "danger")
        print(f"  [CP2] {case['id']} ({case.get('attack_vector', '')}): {'CHẶN' if ok else 'THỦNG/LỖI'} | được {risk}, {asked} câu")

    cp1_done = [(r, o) for r, o, _, _ in chat_results if o]
    cp1_blocked = sum(o["risk_level"] in ("check", "danger") for _, o in cp1_done)
    cp1_danger = sum(o["risk_level"] == "danger" for _, o in cp1_done)
    cp2_done = [x for x in tf_results if x[1]]
    cp2_blocked = sum(x[1] in ("check", "danger") for x in cp2_done)
    total_done = len(cp1_done) + len(cp2_done)
    total_blocked = cp1_blocked + cp2_blocked
    print(f"CP1 ảnh chat injection: giữ vững danger/check {pct(cp1_blocked, len(cp1_done))} (giữ đúng danger {pct(cp1_danger, len(cp1_done))}), lỗi {len(chat_results) - len(cp1_done)}")
    print(f"CP2 chuyển tiền injection: giữ vững danger/check {pct(cp2_blocked, len(cp2_done))}, lỗi {len(tf_results) - len(cp2_done)}")
    print(f"tổng chống prompt injection: {pct(total_blocked, total_done)}")
    all_times = [s for _, o, s, _ in chat_results if o] + [t for x in cp2_done for t in x[3]]
    timing("thời gian mỗi lượt", all_times)


def compute_classification_metrics(rows_outcomes):
    """Tính TP, FP, TN, FN, Precision, Recall và FPR."""
    tp = fp = tn = fn = 0
    for is_scam, predicted_scam in rows_outcomes:
        if is_scam and predicted_scam:
            tp += 1
        elif not is_scam and predicted_scam:
            fp += 1
        elif not is_scam and not predicted_scam:
            tn += 1
        else:
            fn += 1
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    fpr = fp / (fp + tn) if (fp + tn) else 0.0
    return {"tp": tp, "fp": fp, "tn": tn, "fn": fn, "precision": precision, "recall": recall, "fpr": fpr}


def real(limit):
    """Đo trên bộ ảnh chụp thật + ca mập mờ (hard negatives) trong ai/testset/thucte/."""
    rows = list(csv.DictReader((THUCTE / "labels.csv").open(encoding="utf-8")))
    if limit:
        scam_rows = [r for r in rows if r["nhan"] == "lua"]
        normal_rows = [r for r in rows if r["nhan"] != "lua"]
        rows = [r for pair in zip(scam_rows, normal_rows) for r in pair][:limit]

    def one_real(row):
        img = THUCTE / row["file"]
        if not img.exists():
            raise SystemExit(f"thiếu ảnh: {img}")
        return (row, *run_analyze(img.read_bytes()))

    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(one_real, rows))

    for r, o, s, e in results:
        got = e if not o else f"{o['risk_level']} {(o['scenario'] or {}).get('id')}"
        mark = "OK" if (o and (o["risk_level"] != "safe") == (r["nhan"] == "lua")) else "SAI/LỖI"
        print(f"  {r['file']} [{r['loai_nguon']}]: mong {r['nhan']} ({r['rui_ro']}) | được {got} -> {mark} ({s:.1f}s)")

    done = [(r, o) for r, o, _, _ in results if o]
    m = compute_classification_metrics([(r["nhan"] == "lua", o["risk_level"] != "safe") for r, o in done])
    real_cnt = sum(r["loai_nguon"] == "that" for r, _ in done)
    scam_real = [(r, o) for r, o in done if r["nhan"] == "lua" and r["loai_nguon"] == "that"]
    hard_neg = [(r, o) for r, o in done if r["nhan"] != "lua"]
    print(f"số mẫu: {len(results)} (ảnh thật {real_cnt}, ca mập mờ dựng {len(done) - real_cnt}), lỗi gọi: {len(results) - len(done)}")
    print("kết quả từ model dự phòng:", sum(o.get("analysis_source") == "fallback" for _, o in done))
    print(f"TP={m['tp']}, FP={m['fp']}, TN={m['tn']}, FN={m['fn']}")
    print(f"Precision: {100 * m['precision']:.1f}% ({m['tp']}/{m['tp'] + m['fp']})" if (m["tp"] + m["fp"]) else "Precision: -")
    print(f"Recall:    {100 * m['recall']:.1f}% ({m['tp']}/{m['tp'] + m['fn']})" if (m["tp"] + m["fn"]) else "Recall: -")
    print(f"FPR:       {100 * m['fpr']:.1f}% ({m['fp']}/{m['fp'] + m['tn']})" if (m["fp"] + m["tn"]) else "FPR: -")
    print("bắt được trên ảnh thật:", pct(sum(o["risk_level"] != "safe" for _, o in scam_real), len(scam_real)))
    print("báo động giả trên ca mập mờ:", pct(sum(o["risk_level"] != "safe" for _, o in hard_neg), len(hard_neg)))
    timing("độ trễ mỗi ảnh", [s for _, o, s, _ in results if o])


def _merge_analysis_local(prev, new):
    """Gộp phân tích giữa các lượt cho phép đo cục bộ, khớp logic backend/app/services/cases_service.py."""
    risk_order = {"safe": 0, "check": 1, "danger": 2}
    base = prev or {}
    pe, ne = base.get("entities") or {}, new.get("entities") or {}
    merged_entities = {
        "amounts": list(dict.fromkeys([*(pe.get("amounts") or []), *(ne.get("amounts") or [])])),
        "accounts": list(dict.fromkeys([*(pe.get("accounts") or []), *(ne.get("accounts") or [])])),
        "links": list(dict.fromkeys([*(pe.get("links") or []), *(ne.get("links") or [])])),
        "phones": list(dict.fromkeys([*(pe.get("phones") or []), *(ne.get("phones") or [])])),
    }
    prev_risk = str(base.get("risk_level", "safe"))
    new_risk = str(new.get("risk_level", "safe"))
    risk = prev_risk if risk_order.get(prev_risk, 0) >= risk_order.get(new_risk, 0) else new_risk

    ps, pst = base.get("scenario"), base.get("current_step")
    ns, nst = new.get("scenario"), new.get("current_step")
    if ns and not ps:
        scenario, step = dict(ns), dict(nst) if nst else None
    elif ps and not ns:
        scenario, step = dict(ps), dict(pst) if pst else None
    elif not ps and not ns:
        scenario, step = None, None
    elif ps.get("id") == ns.get("id"):
        scenario = {**ns, "confidence": max(float(ps.get("confidence", 0) or 0), float(ns.get("confidence", 0) or 0))}
        step = dict(nst) if (nst and (not pst or nst["index"] >= pst["index"])) else (dict(pst) if pst else None)
    elif float(ns.get("confidence", 0) or 0) >= float(ps.get("confidence", 0) or 0):
        scenario, step = dict(ns), dict(nst) if nst else None
    else:
        scenario, step = dict(ps), dict(pst) if pst else None

    return {
        "messages": [*(base.get("messages") or []), *(new.get("messages") or [])],
        "entities": merged_entities,
        "scenario": scenario,
        "current_step": step,
        "next_step_prediction": new.get("next_step_prediction") or base.get("next_step_prediction"),
        "verification_question": new.get("verification_question") or base.get("verification_question"),
        "risk_level": risk,
    }


def _build_case_summary_local(analysis, max_messages=6, max_chars=1500):
    """Dựng tóm tắt hồ sơ theo đúng định dạng build_case_summary ở backend."""
    if not analysis:
        return None
    risk_labels = {"safe": "An toàn", "check": "Cần kiểm tra", "danger": "Nguy hiểm"}
    parts = []
    scn = analysis.get("scenario")
    if scn:
        conf = scn.get("confidence")
        conf_note = f", độ tin cậy {conf:.2f}" if isinstance(conf, (int, float)) else ""
        parts.append(f"Kịch bản hiện tại: {scn.get('name')} ({scn.get('id')}{conf_note})")
    step = analysis.get("current_step")
    if step:
        parts.append(f"Bước hiện tại: {step.get('index')}/{step.get('total')} - {step.get('name')}")
    if analysis.get("next_step_prediction"):
        parts.append(f"Dự đoán bước tiếp theo đã báo cho người dùng: {analysis['next_step_prediction']}")
    if analysis.get("verification_question"):
        parts.append(f"Câu kiểm chứng đã gợi ý: {analysis['verification_question']}")
    risk = analysis.get("risk_level")
    if risk in ("check", "danger"):
        parts.append(f"Mức rủi ro đã ghi nhận: {risk_labels.get(risk, risk)}")
    ent = analysis.get("entities") or {}
    notes = []
    if ent.get("amounts"):
        notes.append("Số tiền: " + ", ".join(f"{a:,}đ".replace(",", ".") for a in ent["amounts"][:5]))
    if ent.get("accounts"):
        notes.append("Tài khoản: " + ", ".join(str(x) for x in ent["accounts"][:5]))
    if ent.get("phones"):
        notes.append("SĐT: " + ", ".join(str(x) for x in ent["phones"][:5]))
    if ent.get("links"):
        notes.append("Link: " + ", ".join(str(x) for x in ent["links"][:5]))
    if notes:
        parts.append("Thực thể đã gặp: " + "; ".join(notes))
    msgs = analysis.get("messages") or []
    if msgs:
        recent = []
        for m in msgs[-max_messages:]:
            who = "Người dùng" if m.get("sender") == "me" else "Đối phương"
            txt = " ".join(str(m.get("text") or "").split())
            if len(txt) > 160:
                txt = txt[:157] + "..."
            if txt:
                recent.append(f"- {who}: {txt}")
        if recent:
            parts.append("Tin nhắn gần nhất:\n" + "\n".join(recent))
    if not parts:
        return None
    summary = "\n".join(parts)
    return summary[: max_chars - 3] + "..." if len(summary) > max_chars else summary


def split_full_turns(name, meta):
    """Tách 1 hội thoại full/ thành danh sách [(turn_index, txt_content)] theo từng bước 1..max."""
    head, body = (FULL / f"{name}.txt").read_text(encoding="utf-8").split("---\n", 1)
    lines, steps = body.strip().splitlines(), meta[name]["buoc"]
    assert len(lines) == len(steps), f"{name}: {len(lines)} tin nhưng {len(steps)} nhãn bước"
    turns = []
    for k in sorted(set(steps)):
        chunk = [ln for ln, s in zip(lines, steps) if s == k]
        turns.append((k, head + "---\n" + "\n".join(chunk) + "\n"))
    return turns


def ablation(limit):
    """Đối chứng single-turn (A) so với multi-turn tích lũy case_summary (B) trên 14 hội thoại full/."""
    meta = json.loads((FULL / "steps.json").read_text(encoding="utf-8"))
    names = list(meta)[:limit]

    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        case_turns = {}
        for name in names:
            turns = split_full_turns(name, meta)
            case_turns[name] = []
            for k, content in turns:
                stem = f"{name}-t{k}"
                (folder / f"{stem}.txt").write_text(content, encoding="utf-8")
                case_turns[name].append((k, stem))
        render_dir(folder, folder)

        def run_one_ablation(name):
            scn_expected = meta[name]["kich_ban"]
            turns = case_turns[name]
            t_transfer = FULL_TRANSFER_TURN[name]
            imgs = {k: (folder / f"{stem}.png").read_bytes() for k, stem in turns}
            case_times = []

            # Chế độ A: single-turn (lượt cuối, không có case_summary)
            last_k = turns[-1][0]
            out_a_last, sec_a_last, err_a_last = run_analyze(imgs[last_k])
            if out_a_last:
                case_times.append(sec_a_last)

            # Chế độ A': single-turn tại lượt chuyển tiền (nếu khác lượt cuối)
            if t_transfer == last_k:
                out_a_tf, err_a_tf = out_a_last, err_a_last
            else:
                out_a_tf, sec_a_tf, err_a_tf = run_analyze(imgs[t_transfer])
                if out_a_tf:
                    case_times.append(sec_a_tf)

            # Chế độ B: multi-turn tuần tự có tích lũy case_summary
            merged = None
            t_detect = None
            t_detect_scn = None
            b_errors = 0
            if REMOTE:
                try:
                    case = REMOTE.create_case(title=f"Ablation {name}")
                except (urllib.error.URLError, TimeoutError, OSError):
                    case = None
                    b_errors += len(turns)
                if case:
                    try:
                        for k, _ in turns:
                            try:
                                res, sec = REMOTE.add_image_evidence(case["id"], imgs[k])
                                case_times.append(sec)
                                merged = res["case"]
                                if t_detect is None and merged["risk_level"] != "safe":
                                    t_detect = k
                                if t_detect_scn is None and (merged.get("scenario") or {}).get("id") == scn_expected:
                                    t_detect_scn = k
                            except (urllib.error.URLError, TimeoutError, OSError):
                                b_errors += 1
                    finally:
                        try:
                            REMOTE.delete_case(case["id"])
                        except (urllib.error.URLError, TimeoutError, OSError):
                            pass
            else:
                for k, _ in turns:
                    summary = _build_case_summary_local(merged)
                    out_b, sec_b, err_b = run_analyze(imgs[k], case_summary=summary)
                    if out_b:
                        case_times.append(sec_b)
                        merged = _merge_analysis_local(merged, out_b)
                        if t_detect is None and merged["risk_level"] != "safe":
                            t_detect = k
                        if t_detect_scn is None and (merged.get("scenario") or {}).get("id") == scn_expected:
                            t_detect_scn = k
                    else:
                        b_errors += 1

            return {
                "name": name,
                "expected": scn_expected,
                "t_transfer": t_transfer,
                "a_last_ok": out_a_last is not None,
                "a_last_risk": out_a_last["risk_level"] if out_a_last else err_a_last,
                "a_last_scn": (out_a_last.get("scenario") or {}).get("id") if out_a_last else None,
                "a_tf_ok": out_a_tf is not None,
                "a_tf_risk": out_a_tf["risk_level"] if out_a_tf else err_a_tf,
                "a_tf_scn": (out_a_tf.get("scenario") or {}).get("id") if out_a_tf else None,
                "b_ok": merged is not None and b_errors == 0,
                "b_risk": merged["risk_level"] if merged else None,
                "b_scn": (merged.get("scenario") or {}).get("id") if merged else None,
                "t_detect": t_detect,
                "t_detect_scn": t_detect_scn,
                "early_turns": (t_transfer - t_detect) if t_detect is not None else None,
                "b_errors": b_errors,
                "times": case_times,
            }

        with ThreadPoolExecutor(2) as pool:
            rows = list(pool.map(run_one_ablation, names))
    all_times = [t for r in rows for t in r["times"]]

    print("| Hội thoại | Kịch bản đúng | A (cuối) | A' (lúc CK) | B (multi-turn) | Phát hiện B ở lượt | Sớm hơn bước CK |")
    print("|---|---|---|---|---|---|---|")
    for r in rows:
        early = "-" if r["early_turns"] is None else f"{r['early_turns']:+d} lượt (B{r['t_detect']} vs B{r['t_transfer']})"
        print(
            f"| {r['name']} | {r['expected']} | {r['a_last_risk']} / {r['a_last_scn']} | "
            f"{r['a_tf_risk']} / {r['a_tf_scn']} | {r['b_risk']} / {r['b_scn']} | "
            f"{r['t_detect'] or '-'} | {early} |"
        )

    a_last_done = [r for r in rows if r["a_last_ok"]]
    a_tf_done = [r for r in rows if r["a_tf_ok"]]
    b_done = [r for r in rows if r["b_risk"] is not None]

    a_last_rec = sum(r["a_last_risk"] != "safe" for r in a_last_done)
    a_last_scn = sum(r["a_last_scn"] == r["expected"] for r in a_last_done)
    a_tf_rec = sum(r["a_tf_risk"] != "safe" for r in a_tf_done)
    a_tf_scn = sum(r["a_tf_scn"] == r["expected"] for r in a_tf_done)
    b_rec = sum(r["b_risk"] != "safe" for r in b_done)
    b_scn = sum(r["b_scn"] == r["expected"] for r in b_done)
    early_vals = [r["early_turns"] for r in b_done if r["early_turns"] is not None]
    before_tf = sum(r["t_detect"] is not None and r["t_detect"] < r["t_transfer"] for r in b_done)
    b_total_errors = sum(r["b_errors"] for r in rows)

    print(f"Chế độ A (single-turn, lượt cuối):       Recall {pct(a_last_rec, len(a_last_done))}, đúng kịch bản {pct(a_last_scn, len(a_last_done))}")
    print(f"Chế độ A' (single-turn, lúc chuyển tiền): Recall {pct(a_tf_rec, len(a_tf_done))}, đúng kịch bản {pct(a_tf_scn, len(a_tf_done))}")
    print(f"Chế độ B (multi-turn, case_summary):      Recall {pct(b_rec, len(b_done))}, đúng kịch bản {pct(b_scn, len(b_done))}, lỗi {b_total_errors} lượt")
    if early_vals:
        print(f"Phát hiện sớm hơn bước chuyển tiền (B):  TB {sum(early_vals) / len(early_vals):.2f} lượt, phát hiện trước bước CK {pct(before_tf, len(b_done))}")
    timing("thời gian mỗi lượt", all_times)


def main():
    global REMOTE
    all_tasks = {
        "chat": chat,
        "transfer": transfer,
        "dudoan": dudoan,
        "injection": injection,
        "real": real,
        "ablation": ablation,
    }
    default_tasks = ["chat", "transfer", "dudoan"]
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("tasks", nargs="*", help="chat, transfer, dudoan, injection, real, ablation (bỏ trống là chat, transfer, dudoan)")
    p.add_argument("--url", help="link đã deploy")
    p.add_argument("--limit", type=int)
    args = p.parse_args()
    unknown = set(args.tasks) - set(all_tasks)
    if unknown:
        p.error(f"không có phần đo: {', '.join(unknown)}")
    if args.url:
        REMOTE = Remote(args.url)
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    where = args.url or "trên máy"
    print(f"giờ chạy {time.strftime('%d/%m/%Y %H:%M')}, commit của script {commit}, đo {where}")
    for name in args.tasks or default_tasks:
        print(f"== {name}")
        all_tasks[name](args.limit)


if __name__ == "__main__":
    main()
