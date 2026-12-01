"""Chạy lại các vụ tái hiện qua API thật, ghi kết quả cho trang /tai-hien.

Mỗi vụ: tạo một hồ sơ, gửi từng lượt tin nhắn vào hồ sơ như người dùng làm ở CP1, đến lượt
nạn nhân chuyển tiền thì chạy CP2 với hồ sơ đó, cuối cùng xóa hồ sơ. Kết quả ghi vào
frontend/src/data/replay/<id>.result.json.

Cần backend có LLM key thật. Với USE_MOCK_AI=true kết quả là giả, chỉ dùng để thử giao diện,
nên script từ chối ghi vào thư mục dữ liệu trừ khi truyền --out.

    python tools/replay/run.py --api http://localhost:8000 --model ag/gemini-4-hydrogen-low
    python tools/replay/run.py --only kiem-sat-vien-da-nang
"""

from __future__ import annotations

import argparse
import json
import secrets
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "frontend" / "src" / "data" / "replay"
SENDER = {"me": "Tôi"}


def call(api, method, path, device, body=None, form=None, timeout=90):
    headers = {"X-Device-Id": device}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif form is not None:
        boundary = "replay" + secrets.token_hex(8)
        parts = []
        for k, v in form.items():
            parts.append(
                f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'
            )
        parts.append(f"--{boundary}--\r\n")
        data = "".join(parts).encode("utf-8")
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
    req = urllib.request.Request(api + path, data=data, headers=headers, method=method)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                raw = res.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 3:
                time.sleep(20)
                continue
            raise RuntimeError(f"{method} {path} -> {e.code} {e.read()[:300]!r}") from e
    raise RuntimeError(f"{method} {path}: hết lượt thử")


def chat_text(case, turn):
    lines = [f"{SENDER.get(m['sender'], case['contact'])}: {m['text']}" for m in turn["messages"]]
    return "\n".join(lines)


def run_case(api, case):
    device = f"replay-{case['id']}-{secrets.token_hex(3)}"
    created = call(api, "POST", "/api/cases", device, body={"title": case["title"][:80], "channel": case["channel"]})
    case_id = created["id"]
    turns, transfer_out, evidence_turn = [], None, {}
    try:
        for i, turn in enumerate(case["turns"]):
            start = time.time()
            res = call(api, "POST", f"/api/cases/{case_id}/evidence", device,
                       form={"kind": "text", "content": chat_text(case, turn)})
            secs = round(time.time() - start, 1)
            ev, merged = res["evidence"], res["case"]
            a = ev["analysis"]
            evidence_turn[ev["id"]] = i
            latest = merged["predictions"][0] if merged.get("predictions") else None
            created_here = (
                latest is not None
                and a.get("next_step_prediction") is not None
                and latest["created_at"] == ev["created_at"]
            )
            turns.append({
                "risk_level": a["risk_level"],
                "case_risk_level": merged["risk_level"],
                "scenario": merged.get("scenario"),
                "current_step": merged.get("current_step"),
                "next_step_prediction": a.get("next_step_prediction"),
                "prediction_created_at": latest["created_at"] if created_here else None,
                "flagged": [f["quote"] for f in a.get("flagged_sentences", [])][:3],
                "advice": (a.get("advice") or [None])[0],
                "analysis_source": a.get("analysis_source", "primary"),
                "seconds": secs,
            })
            print(f"  lượt {i + 1}: {a['risk_level']} / hồ sơ {merged['risk_level']} "
                  f"{(merged.get('current_step') or {}).get('index')} ({secs}s)")

            tr = turn.get("transfer")
            if tr:
                start = time.time()
                body = {k: tr[k] for k in ("amount", "recipient_name", "recipient_account", "note")}
                step = call(api, "POST", "/api/transfers/check", device, body={**body, "case_id": case_id})
                asked = []
                answers = iter(tr.get("answers") or ["Tôi không muốn trả lời"])
                while step["status"] == "question":
                    asked.append(step["question"])
                    step = call(api, "POST", f"/api/transfers/{step['transfer_id']}/answer", device,
                                body={"answer": next(answers, "Tôi không muốn trả lời")})
                transfer_out = {
                    "turn": i,
                    "status": step["status"],
                    "questions": asked,
                    "verdict": step.get("verdict"),
                    "seconds": round(time.time() - start, 1),
                }
                v = step.get("verdict") or {}
                print(f"  CP2: {step['status']} {v.get('risk_level', '')} ({transfer_out['seconds']}s)")

        # Dự đoán nào thành sự thật, ở lượt nào
        final = call(api, "GET", f"/api/cases/{case_id}", device)
        by_created = {p["created_at"]: p for p in final.get("predictions", [])}
        for t in turns:
            p = by_created.get(t.pop("prediction_created_at"))
            t["prediction"] = None if p is None else {
                "text": p["text"],
                "status": p["status"],
                "confirmed_turn": evidence_turn.get(p.get("confirmed_by_evidence_id")),
            }
    finally:
        try:
            call(api, "DELETE", f"/api/cases/{case_id}", device)
        except RuntimeError as e:
            print(f"  không xóa được hồ sơ {case_id}: {e}", file=sys.stderr)
    return {"turns": turns, "transfer": transfer_out}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://localhost:8000")
    ap.add_argument("--model", default="", help="tên model backend đang dùng, ghi vào kết quả")
    ap.add_argument("--only", default="", help="chỉ chạy vụ có id này")
    ap.add_argument("--out", default="", help="thư mục ghi kết quả (mặc định: thư mục dữ liệu)")
    ap.add_argument("--mock", action="store_true", help="backend đang chạy USE_MOCK_AI, kết quả là giả")
    args = ap.parse_args()
    if args.mock and not args.out:
        sys.exit("Kết quả mock không được ghi vào thư mục dữ liệu. Truyền --out tới thư mục khác.")
    out_dir = Path(args.out) if args.out else DATA
    out_dir.mkdir(parents=True, exist_ok=True)

    for path in sorted(DATA.glob("*.case.json")):
        case = json.loads(path.read_text(encoding="utf-8"))
        if args.only and case["id"] != args.only:
            continue
        print(case["id"])
        result = run_case(args.api.rstrip("/"), case)
        result = {
            "id": case["id"],
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "model": args.model or None,
            "mock": args.mock,
            **result,
        }
        target = out_dir / f"{case['id']}.result.json"
        target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"  -> {target}")


if __name__ == "__main__":
    main()
