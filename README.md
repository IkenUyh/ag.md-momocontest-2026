# ag.md-momocontest-2026

Bài dự thi MoMo Tech Contest 2026. Hệ thống chống lừa đảo cho người dùng ví điện tử, gồm 3 checkpoint dọc hành trình một vụ lừa đảo (hồ sơ nghi vấn, lúc chuyển tiền, giờ vàng sau khi bị lừa), nối với nhau bằng một hồ sơ nghi vấn đi xuyên suốt.

## Cấu trúc

- `frontend/`: giao diện web cho điện thoại (React, Vite, TypeScript, Tailwind CSS).
- `backend/`: API (Python, FastAPI, PostgreSQL hoặc SQLite).
- `ai/`: module phân tích bằng AI và thư viện kịch bản lừa đảo.
- `docs/`: hợp đồng API, tài liệu deploy.
- `tools/chat-render/`: script dựng file văn bản đoạn chat thành ảnh chụp màn hình giả để làm bộ test.

## Cách chạy

Frontend:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Backend:

```bash
cd backend
cp .env.example .env
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
docker compose up -d
USE_MOCK_AI=true .venv/bin/uvicorn app.main:app --reload --port 8000
```

Nếu không bật Docker Postgres khi chạy thử nhanh, đặt `DATABASE_URL=sqlite:///./data/app.db` trong `backend/.env`. Để nối AI thật, đặt `USE_MOCK_AI=false` cùng `LLM_API_KEY`, `LLM_BASE_URL` và `LLM_MODEL` trong `backend/.env`. Chi tiết chạy kiểm thử xem thêm tại [backend/README.md](backend/README.md).

Kiểm tra thư viện AI từ gốc repo:

```bash
backend/.venv/bin/python ai/test_analyze.py
```

## Công nghệ sử dụng

- Frontend: React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query.
- Backend: Python 3.12, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, PostgreSQL qua `psycopg` (hỗ trợ SQLite cho môi trường thử nghiệm), HTTPX.
- Hạ tầng: AWS (EC2 `t4g.small` chạy Docker Compose gồm PostgreSQL 16, backend và nginx, CloudFront cấp HTTPS). Cách deploy xem [docs/deploy.md](docs/deploy.md).
- Phân tích AI và luật cứng: mô hình AI đa phương thức đọc ảnh chụp và văn bản tiếng Việt qua giao thức OpenAI API, kiểm tra đầu ra bằng JSON Schema (`jsonschema`), kết hợp luật kiểm tra link độc hại cục bộ và Google Safe Browsing v4.

## Tài sản có sẵn

Cập nhật sau.

## Thư viện mã nguồn mở

- Playwright (Apache-2.0) và font Roboto qua `@fontsource/roboto` (SIL Open Font License 1.1), dùng trong `tools/chat-render/`.

- `pillow` (MIT-CMU), chỉ dùng trong `ai/bench/`.

Thư viện phía backend khai báo trong [backend/requirements.txt](backend/requirements.txt):

- `fastapi` (MIT)
- `uvicorn[standard]` (BSD-3-Clause)
- `pydantic` (MIT)
- `sqlalchemy` (MIT)
- `python-multipart` (Apache-2.0)
- `httpx` (BSD-3-Clause)
- `jsonschema` (MIT)
- `psycopg[binary]` (LGPL-3.0-or-later)
- `pytest` (MIT)

## Công cụ AI đã dùng

Model dùng trong sản phẩm: `gemini-3.8-flash-low` (đa phương thức), gọi qua dịch vụ trung gian bên thứ ba (trammay.xyz) theo API kiểu OpenAI. Đội không tự train. Ảnh chụp và văn bản người dùng gửi để phân tích đi qua dịch vụ này. Kết quả so với các model khác: [ai/bench/KET_QUA.md](ai/bench/KET_QUA.md).

Công cụ AI dùng để viết code và tài liệu: Claude Code (Anthropic), dùng cho module `ai/`, bộ test tự dựng và một phần backend, frontend.

<!-- TODO cả đội: bổ sung công cụ AI mỗi người đã dùng. -->

## Nguồn dữ liệu

Dữ liệu mẫu và 7 kịch bản lừa đảo trong `ai/scenarios/` tham khảo mô tả chiêu thức từ cảnh báo công khai của Bộ Công an, Cục An toàn thông tin và báo chí chính thống. Toàn bộ tên người, số điện thoại (`0900 000 00x`), số tài khoản (`0000 1111 2222`) và tên miền (`.example`, `.test`) trong dữ liệu demo và bộ test đều được tạo giả hoàn toàn.
