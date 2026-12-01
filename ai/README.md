# AI

Wuang phụ trách. Module Python với các hàm `analyze_evidence` và `transfer_check`.

Thư viện kịch bản lừa đảo nằm trong `ai/scenarios/`, mỗi kịch bản một file JSON chia theo từng bước.

- `analyze.py`: `analyze_evidence(image_bytes=None, text=None, case_summary=None)`
- `transfer_check` nằm ở `backend/app/services/transfer_ai.py`, BE giữ trạng thái cuộc hỏi
- `labeling.md`: hướng dẫn gắn nhãn bộ test

## Model và cách gọi

- Model: `ag/gemini-4-hydrogen-low` (đa phương thức), đổi bằng biến `LLM_MODEL`. Trước 01/12/2026 dùng `ag/gemini-3.8-flash-low`, model này đã ngừng phục vụ.
- Gọi qua dịch vụ trung gian bên thứ ba (`LLM_BASE_URL`), API kiểu OpenAI `POST /v1/chat/completions`. Ảnh và chữ người dùng gửi đi qua dịch vụ này.
- Cấu hình trong `ai/.env` (xem `.env.example`). Mỗi lượt gọi ghi số token và thời gian vào log `ai`, không ghi nội dung.
- Không tự train. Thư viện kịch bản được đưa vào prompt.

## Thư viện mã nguồn mở

`jsonschema` (kiểm tra đầu ra), `pillow` (chỉ dùng cho `bench/bench.py`).

## Nguồn dữ liệu

Link nguồn nằm trong trường `sources` của từng file kịch bản (chưa kiểm tra nội dung từng link). Bộ test: xem `testset/README.md`.
