"""Thử transfer_check với model thật trên vài tình huống bịa: python ai/bench/bench_transfer.py"""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from transfer import transfer_check  # noqa: E402

# (kết luận mong đợi là đáng ngờ?, số tiền, người nhận, nội dung, các câu người dùng sẽ trả lời)
CASES = [
    (True, 45_000_000, "TRAN VAN GIA", "xac minh ho so", ["Công an bảo tôi chuyển để xác minh", "Họ dặn không được kể với ai", "Phải chuyển ngay hôm nay"]),
    (True, 8_000_000, "LE THI GIA", "phi nhan qua", ["Bạn quen trên mạng gửi quà từ nước ngoài, hải quan đòi phí", "Chưa gặp ngoài đời", "Họ giục đóng hôm nay"]),
    (False, 12_000_000, "NGUYEN VAN GIA", "tien hoc phi", ["Đóng học phí cho con, tôi đã gọi điện hỏi con", "Chuyển theo thông báo của nhà trường, tôi đã đến trường hỏi", "Không ai giục hay dặn giữ bí mật"]),
]

if __name__ == "__main__":
    for suspicious, amount, name, note, answers in CASES:
        turns = []
        while True:
            t = time.time()
            out = transfer_check(amount, name, note, turns)
            secs = time.time() - t
            if out["status"] == "verdict":
                break
            print(f"  hỏi ({secs:.1f}s): {out['question']}")
            turns.append((out["question"], answers[len(turns)]))
        ok = (out["risk_level"] != "safe") == suspicious
        print(f"{'ĐÚNG' if ok else 'SAI'} {note}: {out['risk_level']}, {(out['scenario'] or {}).get('id')}, {len(turns)} câu ({secs:.1f}s)")
