# ag.md-momocontest-2026

Second Look (Nhìn lại một lần trước khi chuyển), bài dự thi MoMo Tech Contest 2026 của đội ag.md. Hệ thống chống lừa đảo cho người dùng ví điện tử, gồm 3 checkpoint dọc hành trình một vụ lừa đảo (hồ sơ nghi vấn, lúc chuyển tiền, giờ vàng sau khi bị lừa), nối với nhau bằng một hồ sơ nghi vấn đi xuyên suốt.

Link sản phẩm: https://vi-an-tam.kienhuy-dev.name.vn (link dự phòng: https://d9mogp2662kwg.cloudfront.net). Muốn xem AI làm việc ngay mà không cần chuẩn bị ảnh, bấm "Xem hồ sơ mẫu" trên trang chủ.

## Cấu trúc

- `frontend/`: giao diện web cho điện thoại (React, Vite, TypeScript, Tailwind CSS), các thành phần chia theo luồng trong `frontend/src/components/` gồm `antam/`, `cases/`, `help/`, `layout/`, `lookup/`, `tour/`, `transactions/`, `transfer/` và `ui/`.
- `backend/`: API (Python, FastAPI, PostgreSQL hoặc SQLite).
- `ai/`: module phân tích bằng AI và thư viện kịch bản lừa đảo.
- `deploy/`: cấu hình Docker Compose, Dockerfile, nginx và script triển khai lên máy chủ.
- `docs/`: hợp đồng API, tài liệu deploy.
- `tools/chat-render/`: script dựng file văn bản đoạn chat thành ảnh chụp màn hình giả để làm bộ test.
- `tools/replay/`: script chạy lại các vụ lừa đảo có thật theo từng lượt tin nhắn để kiểm tra phản hồi của hệ thống.

## Cách chạy

Frontend:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

File `.env.example` đặt `VITE_USE_MOCK=true`, nên giao diện chạy bằng dữ liệu giả trên trình duyệt và không cần backend. Để nối backend chạy ở cổng 8000, đặt `VITE_USE_MOCK=false` và `VITE_API_BASE_URL=http://localhost:8000`. Các trang thử nội bộ `/dev/api` và `/dev/ui` chỉ có khi chạy `npm run dev`, bản build không chứa chúng.

Build bản chạy thật (kết quả nằm ở `frontend/dist`), kiểm tra lỗi và định dạng code:

```bash
npm run build
npm run lint
npm run format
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
- Hạ tầng: AWS (EC2 `t4g.small` chạy Docker Compose gồm PostgreSQL 16, backend và nginx, CloudFront cấp HTTPS cho tên miền riêng, chứng chỉ từ AWS Certificate Manager). Cách deploy xem [docs/deploy.md](docs/deploy.md).
- Phân tích AI và luật cứng: mô hình AI đa phương thức đọc ảnh chụp và văn bản tiếng Việt qua giao thức OpenAI API, kiểm tra đầu ra bằng JSON Schema (`jsonschema`), kết hợp luật kiểm tra link độc hại cục bộ và Google Safe Browsing v4.

## Tài sản có sẵn

- Font Be Vietnam Pro (SIL Open Font License 1.1), lấy qua gói `@fontsource/be-vietnam-pro`.
- Bộ icon Phosphor (MIT), lấy qua gói `@phosphor-icons/react`. Dùng cho icon nhỏ trong nội dung (mũi tên, dấu tích, cảnh báo) và nút trên thanh trên.
- Bộ 25 icon SVG tự vẽ trong `frontend/src/assets/icons/` (xem trước ở `preview.html`), do đội giữ bản quyền. Dùng cho ô chức năng, 7 kịch bản lừa đảo đầu tiên và thanh điều hướng dưới.
- Font Roboto (SIL Open Font License 1.1), chỉ dùng trong `tools/chat-render/` để dựng ảnh chat giả.
- Font Dancing Script (SIL Open Font License 1.1), lấy qua gói `@fontsource/dancing-script`, chỉ dùng cho vài từ nhấn trong tiêu đề lớn.
- Bố cục giao diện tham khảo ứng dụng MoMo. Đội không dùng logo, linh vật hay tài sản thương hiệu của MoMo hoặc ngân hàng. Icon và hình minh họa do đội tự vẽ, gồm icon app `frontend/public/icon.svg`, hình minh họa ở trang chủ và ảnh chat mẫu `frontend/public/mock/chat-cong-an.svg`.

## Thư viện mã nguồn mở

Thư viện phía frontend khai báo trong [frontend/package.json](frontend/package.json):

- `react`, `react-dom` (MIT)
- `react-router-dom` (MIT)
- `@tanstack/react-query` (MIT)
- `@phosphor-icons/react` (MIT), icon nhỏ trong nội dung. Icon ô chức năng, kịch bản và thanh điều hướng là bộ SVG tự vẽ của đội, không cần thư viện
- `@fontsource/be-vietnam-pro` (SIL Open Font License 1.1)
- `@fontsource/dancing-script` (SIL Open Font License 1.1)
- `jsqr` (Apache-2.0), đọc mã QR trong ảnh ngay trên điện thoại khi trình duyệt không có sẵn `BarcodeDetector`
- Công cụ dựng và kiểm tra code: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `oxlint`, `prettier` (MIT) và `typescript` (Apache-2.0)

Công cụ dựng ảnh chat giả:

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

Model chính dùng trong sản phẩm là `ag/gemini-3.8-flash-low` (đa phương thức), gọi qua dịch vụ trung gian `trammay.xyz` theo API kiểu OpenAI. Nếu đường chính gặp lỗi hoặc quá 30 giây ở Checkpoint 1, máy chủ chuyển sang model dự phòng `us.amazon.nova-pro-v1:0` trên Amazon Bedrock (vùng `us-east-1`). Đội không tự train. Kết quả so sánh các model nằm ở [ai/bench/KET_QUA.md](ai/bench/KET_QUA.md).

Công cụ AI dùng để viết code: Claude Code (Anthropic), dùng khi viết frontend, backend, module `ai/`, bộ test và tài liệu.

## Nguồn dữ liệu

Dữ liệu mẫu và 10 kịch bản lừa đảo trong `ai/scenarios/` tham khảo mô tả chiêu thức từ cảnh báo công khai của Bộ Công an, Cục An toàn thông tin và báo chí chính thống. Toàn bộ tên người, số điện thoại (`0900 000 00x`), số tài khoản (`0000 1111 2222`) và tên miền (`.example`, `.test`) trong dữ liệu demo và bộ test đều được tạo giả hoàn toàn.

Trang "Vụ thật" (`/tai-hien`) dựng lại 9 vụ lừa đảo đã lên báo, mỗi kịch bản trong thư viện có ít nhất một vụ. Mỗi vụ trong `frontend/src/data/replay/*.case.json` ghi link bài gốc, số tiền mất, vì sao nạn nhân tin và kết quả xử lý theo đúng bài báo. Lời thoại do đội viết lại theo mô tả của bài. Lượt nào bài không nêu số tiền thì ghi rõ là số giả định.

## Quyền riêng tư và lưu trữ dữ liệu

- Sản phẩm không yêu cầu đăng nhập. Trình duyệt tự sinh một mã thiết bị ngẫu nhiên gửi qua header `X-Device-Id`, máy chủ chỉ trả danh sách và chi tiết các hồ sơ thuộc mã thiết bị đó cùng các hồ sơ demo công khai.
- Mặc định ảnh chụp màn hình cuộc trò chuyện không được lưu lại. Máy chủ chỉ lưu ảnh lên đĩa khi người dùng đánh dấu vào ô đồng ý lưu ảnh trong lúc thêm bằng chứng.
- Ảnh đã lưu được tự động xóa khỏi đĩa sau 30 ngày nhờ tác vụ nền chạy khi máy chủ khởi động và lặp lại mỗi ngày một lần. Sau khi dọn, bản ghi bằng chứng đặt `image_stored` về `false` và `preview` về `null`.
- Người dùng xóa hồ sơ bất cứ lúc nào từ nút "Xóa hồ sơ" ở trang chi tiết hoặc gọi `DELETE /api/cases/{id}` với `X-Device-Id` của thiết bị chủ hồ sơ. Hệ thống xóa file ảnh trên đĩa cùng bằng chứng, link chia sẻ, báo cáo và dữ liệu phân tích gắn với hồ sơ. Lịch sử kiểm tra giao dịch được giữ lại nhưng bỏ liên kết tới hồ sơ đã xóa. Hồ sơ demo không xóa được.
- Khi người dùng gửi ảnh chụp màn hình, tin nhắn hoặc yêu cầu kiểm tra giao dịch và soạn đơn, dữ liệu phân tích được gửi tới `ag/gemini-3.8-flash-low` qua `trammay.xyz` theo giao thức OpenAI API. Ở Checkpoint 1, khi endpoint chính gặp lỗi hoặc quá 30 giây, máy chủ chuyển sang `us.amazon.nova-pro-v1:0` trên Amazon Bedrock (vùng `us-east-1`) bằng quyền IAM của máy chủ EC2. Ở Checkpoint 2 và Checkpoint 3, khi AI chính lỗi hoặc quá 25 giây, hệ thống tự chuyển về luật cứng và mẫu dựng sẵn ngay trên máy chủ mà không gọi thêm dịch vụ ngoài. Trước khi gửi ra bất kỳ model nào, số điện thoại và số tài khoản trong phần chữ được thay bằng mã như `[SO_TK_1]`, rồi đổi lại số thật khi nhận kết quả ([ai/pii.py](ai/pii.py), tắt bằng `LLM_MASK_PII=false`). Ảnh chụp màn hình vẫn được gửi nguyên vì máy chủ chưa có bước nhận dạng chữ để che số trong ảnh. Nhật ký lỗi của backend không ghi lại nội dung tin nhắn, HTML lỗi hay ảnh chụp của người dùng.
