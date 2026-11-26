# AI

Wuang phụ trách. Module Python với các hàm `analyze_evidence` và `transfer_check`.

Thư viện kịch bản lừa đảo nằm trong `ai/scenarios/`, mỗi kịch bản một file JSON chia theo từng bước.

- `analyze.py`: `analyze_evidence(image_bytes=None, text=None, case_summary=None)`
- `transfer.py`: `transfer_check(amount, recipient_name, note, answered_turns, case_summary=None)`, BE giữ trạng thái cuộc hỏi
- `labeling.md`: hướng dẫn gắn nhãn bộ test
