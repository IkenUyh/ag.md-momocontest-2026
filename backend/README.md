# Backend

Backend của hệ thống Second Look, viết bằng Python 3.12, FastAPI, SQLAlchemy và PostgreSQL, hỗ trợ SQLite khi chạy thử hoặc kiểm thử nhanh.

Danh sách endpoint và kiểu dữ liệu nằm trong [docs/api-contract.md](../docs/api-contract.md).

## Cài đặt và chạy cục bộ

Chuẩn bị môi trường ảo từ `backend/`:

```bash
cd backend
cp .env.example .env
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
```

Nếu dùng PostgreSQL cục bộ bằng Docker Compose:

```bash
docker compose up -d
USE_MOCK_AI=true .venv/bin/uvicorn app.main:app --reload --port 8000
```

Nếu chưa muốn bật Docker khi chạy thử trên máy cá nhân, bạn sửa `DATABASE_URL=sqlite:///./data/app.db` trong `backend/.env` rồi chạy thẳng `uvicorn`. Khi nối AI thật, đặt `USE_MOCK_AI=false` cùng ba biến `LLM_API_KEY`, `LLM_BASE_URL` và `LLM_MODEL` trong `backend/.env`.

Chạy toàn bộ bộ kiểm thử `pytest`:

```bash
cd backend
.venv/bin/pytest -v
```

## Biến môi trường

Không đưa file `.env` hay khóa API lên git. Các biến dùng trong backend gồm:

- `ALLOWED_ORIGINS`: danh sách domain frontend được phép gọi API qua CORS, phân tách bằng dấu phẩy, mặc định `http://localhost:5173`.
- `DATABASE_URL`: chuỗi kết nối PostgreSQL hoặc SQLite, mặc định `sqlite:///./data/app.db`. Các URL bắt đầu bằng `postgres://`, `postgresql://` hoặc `postgresql+psycopg2://` được tự động đổi sang `postgresql+psycopg://`.
- `FRONTEND_URL`: domain gốc của frontend dùng để ghép trường `url` khi tạo link chia sẻ. Khi bỏ trống, API trả đường dẫn tương đối `/share/{token}`.
- `LLM_API_KEY`: khóa API cho mô hình AI.
- `LLM_BASE_URL`: địa chỉ máy chủ API tương thích chuẩn OpenAI.
- `LLM_MODEL`: tên mô hình AI sử dụng cho cả Checkpoint 1, 2 và 3.
- `GOOGLE_SAFE_BROWSING_API_KEY`: khóa API Google Safe Browsing v4 tùy chọn để kiểm tra link độc hại, bỏ qua nhẹ nhàng nếu để trống hoặc dịch vụ ngoài lỗi.
- `USE_MOCK_AI`: đặt `true` để chạy bằng dữ liệu AI giả lập theo mẫu, đặt `false` để gọi mô hình AI thật.
- `UPLOAD_DIR`: thư mục lưu ảnh bằng chứng khi người dùng chọn đồng ý lưu, mặc định `./data/uploads`.
- `RATE_LIMIT_AI_PER_MINUTE`: số lượt gọi tối đa trong một cửa sổ trên mỗi địa chỉ IP cho các endpoint gọi AI, mặc định `20`. Đặt `0` để tắt khi chạy thử riêng.
- `RATE_LIMIT_WINDOW_SECONDS`: độ dài cửa sổ giới hạn tần suất tính bằng giây, mặc định `60`.

## Dữ liệu mẫu và bảo vệ hồ sơ demo

Mỗi lần khởi động, `seed_demo_data()` tự kiểm tra và nạp sẵn khi chưa có trong cơ sở dữ liệu:

- Ba hồ sơ mẫu `is_demo = true`: `demo-cong-an` (giả danh công an điều tra, bước 3/5, 2 bằng chứng, mức `danger`), `demo-dau-tu` (lừa đầu tư sinh lời cao kéo dài nhiều ngày, 4 bằng chứng, mức `danger`) và `demo-an-toan` (tin nhắn gia đình bình thường, mức `safe`).
- Hai link chia sẻ mẫu: `demo-share-cong-an` (hạn tới cuối năm 2026, sau mốc kết thúc chấm bài) và `demo-share-het-han` (hết hạn sẵn để kiểm tra mã lỗi `410 SHARE_EXPIRED`).

Để người dùng thử và giám khảo không làm hỏng dữ liệu mẫu dùng chung, `POST /api/cases/{id}/evidence` từ chối thêm bằng chứng vào hồ sơ `is_demo = true` với mã `422 VALIDATION_ERROR`. Các thao tác xem, lập báo cáo giờ vàng hoặc tạo link chia sẻ mới từ hồ sơ mẫu vẫn chạy bình thường và không ghi đè trạng thái `reported` hay `max_amount` gốc.

## Giới hạn tần suất theo IP

Bốn endpoint có gọi AI hoặc xử lý suy luận gồm `POST /api/cases/{id}/evidence`, `POST /api/transfers/check`, `POST /api/transfers/{id}/answer` và `POST /api/cases/{id}/report` được gắn bộ đếm cửa sổ trượt theo địa chỉ IP (`X-Forwarded-For`, `X-Real-IP` hoặc địa chỉ kết nối trực tiếp). Khi vượt ngưỡng `RATE_LIMIT_AI_PER_MINUTE`, API trả HTTP `429` với mã `RATE_LIMITED`.

## Triển khai trên AWS

Backend chạy trong Docker trên một máy EC2, cùng Postgres và nginx, theo cấu hình trong [deploy/](../deploy/) và hướng dẫn ở [docs/deploy.md](../docs/deploy.md). Image dựng từ [deploy/backend.Dockerfile](../deploy/backend.Dockerfile), chạy `uvicorn app.main:app --host 0.0.0.0 --port 8000` với một worker và dùng `/api/health` làm healthcheck. Hàm `ensure_repo_root_in_path()` trong [app/config.py](app/config.py) tự đưa thư mục gốc repo vào `sys.path` nên import module `ai/` chạy ổn định từ cả `backend/` lẫn gốc repo.
