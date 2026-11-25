# Backend

Nguyễn Huy phụ trách. Python, FastAPI, SQLite (hỗ trợ PostgreSQL qua `DATABASE_URL`).

Danh sách API xem [docs/api-contract.md](../docs/api-contract.md).

## Chạy cục bộ (chế độ AI giả)

```bash
cd backend
cp .env.example .env
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
USE_MOCK_AI=true .venv/bin/uvicorn app.main:app --reload --port 8000
```

Chạy kiểm thử:

```bash
cd backend
.venv/bin/pytest -v
```

## Ghi chú triển khai Render (`render.yaml` và `docs/deploy.md`)

- `rootDir: backend`, `buildCommand: pip install -r requirements.txt`, `startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `healthCheckPath: /api/health`.
- `app/config.py` tự thêm thư mục gốc repo vào `sys.path` nên import `ai/` hoạt động cả khi chạy trong `backend/` lẫn từ gốc repo, không cần đặt `PYTHONPATH=.`. `backend/requirements.txt` đã có sẵn `jsonschema>=4.18` dùng cho `ai/analyze.py`.
- Khi cấu hình biến môi trường trên Render (ngoài các biến trong `render.yaml`), bổ sung thêm `USE_MOCK_AI` (`true` ở bản mock, `false` khi nối AI thật), `FRONTEND_URL` (domain Vercel để ghép link chia sẻ) và `UPLOAD_DIR` (nếu cần đổi thư mục lưu ảnh).
- Khi khởi động, backend tự tạo bảng và nạp sẵn 3 hồ sơ demo (`demo-cong-an`, `demo-dau-tu`, `demo-an-toan`) cùng 2 link chia sẻ mẫu để hoạt động ổn định cả khi Render Free khởi động lại.
