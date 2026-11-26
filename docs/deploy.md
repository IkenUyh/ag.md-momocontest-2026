# Tài liệu triển khai (Deploy)

Tài liệu này mô tả cách đưa frontend lên Vercel và backend lên Render để cả đội kiểm thử trực tuyến từ ngày 26/11/2026. Mọi đường dẫn môi trường bên dưới cần được cập nhật ngay sau khi tạo dịch vụ trên dashboard.

## Đường dẫn môi trường

- Frontend trên Vercel: cập nhật sau khi tạo project trên Vercel (ví dụ `https://ag-md-momocontest.vercel.app`)
- Trang thông tin bản dựng: `<URL_VERCEL>/about`
- Backend trên Render: cập nhật sau khi tạo Web Service trên Render (ví dụ `https://ag-md-momocontest-backend.onrender.com`)
- Kiểm tra trạng thái backend: `<URL_RENDER>/api/health`

## Quyền quản trị dashboard

- Kiến Huy (FE, DevOps) giữ quyền quản trị trên Vercel và Render, chịu trách nhiệm nối repo, nhập biến môi trường và kiểm tra domain.
- Nguyễn Huy (BE) phối hợp chốt lệnh khởi động backend, danh sách biến môi trường của BE và phương án lưu cơ sở dữ liệu.
- Wuang (AI) cung cấp tên biến môi trường cho model AI (`LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`), không gửi key lên git.

## Triển khai Frontend trên Vercel

Frontend nằm trong thư mục `frontend/`, dựng bằng Vite và xuất file tĩnh ra `dist/`.

- Root Directory: `frontend`
- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`
- Nhánh triển khai mặc định: `main`

File `frontend/vercel.json` đã được cấu hình rewrite mọi đường dẫn về `/index.html` để khi người dùng mở trực tiếp hoặc tải lại trang con (như `/cases/123` hoặc `/about`) không gặp lỗi 404.

Trang `/about` hiển thị mã commit ngắn của bản dựng (lấy từ `VERCEL_GIT_COMMIT_SHA` khi build trên Vercel, hoặc `git rev-parse --short HEAD` khi build ở máy cá nhân) và có nút kiểm tra nhanh `GET /api/health`.

## Triển khai Backend trên Render

Backend nằm trong thư mục `backend/`, viết bằng Python và FastAPI. File `render.yaml` ở gốc repo là cấu hình triển khai chuẩn cho Render.

- Root Directory: `backend` (`app/config.py` tự đưa thư mục gốc repo vào `sys.path` nên import trực tiếp được module `ai/` mà không cần đặt `PYTHONPATH`)
- Runtime: `Python 3` (khuyến nghị Python `3.12.7`)
- Region: `Singapore` (gần Việt Nam để giảm độ trễ)
- Build Command: `pip install -r requirements.txt` (`backend/requirements.txt` đã gồm sẵn `jsonschema>=4.18` và `psycopg[binary]>=3.2`)
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health Check Path: `/api/health`

Nếu ban tổ chức cấp hạ tầng AWS thì giữ nguyên danh sách biến môi trường, cấu hình CORS và endpoint `/api/health` như tài liệu này.

## Biến môi trường

Không ghi giá trị thật vào repo và không commit file `.env`. Chỉ nhập giá trị trực tiếp trên dashboard của Vercel và Render.

Frontend trên Vercel:

- `VITE_API_BASE_URL`: địa chỉ gốc của backend trên Render, không có dấu `/` ở cuối (ví dụ `https://ag-md-momocontest-backend.onrender.com`)
- `VITE_USE_MOCK`: đặt là `false` trên môi trường thật để frontend gọi backend thay vì dùng dữ liệu giả

Backend và AI trên Render:

- `ALLOWED_ORIGINS`: danh sách domain được phép gọi API qua CORS, phân tách bằng dấu phẩy, gồm domain Vercel của dự án và `http://localhost:5173`
- `FRONTEND_URL`: địa chỉ gốc của frontend trên Vercel, dùng để ghép đường dẫn đầy đủ cho link chia sẻ 7 ngày (`/share/{token}`)
- `LLM_API_KEY`: khóa API của model AI
- `LLM_BASE_URL`: địa chỉ endpoint gọi model AI
- `LLM_MODEL`: tên model AI sử dụng
- `GOOGLE_SAFE_BROWSING_API_KEY`: khóa Google Safe Browsing v4 (tùy chọn, có thể để trống)
- `USE_MOCK_AI`: đặt `false` khi chạy AI thật, hoặc `true` nếu cần chạy bản thử không gọi model
- `UPLOAD_DIR`: thư mục lưu ảnh người dùng đồng ý lưu, mặc định `./data/uploads`
- `RATE_LIMIT_AI_PER_MINUTE`: ngưỡng số lượt gọi các endpoint AI mỗi phút theo địa chỉ IP, mặc định `20`
- `RATE_LIMIT_WINDOW_SECONDS`: thời gian cửa sổ đếm giới hạn tần suất (giây), mặc định `60`
- `DATABASE_URL`: chuỗi kết nối PostgreSQL trên Neon, Supabase hoặc Render Postgres (backend tự chuẩn hóa sang driver `psycopg`)

## Ghi chú vận hành Backend trên Render

### 1. Endpoint kiểm tra trạng thái `GET /api/health`

Backend mở `GET /api/health` trả về HTTP 200 với JSON `{"status": "ok"}`. Render dùng đường dẫn này làm health check, còn frontend dùng để kiểm tra kết nối và CORS từ điện thoại.

### 2. Cấu hình CORS

Backend đọc biến `ALLOWED_ORIGINS`, chỉ cho phép các nguồn đã khai báo cùng header `X-Device-Id`, `Content-Type`, `Accept` và các phương thức `GET`, `POST`, `OPTIONS`.

### 3. Cơ sở dữ liệu PostgreSQL và dữ liệu mẫu trên Render

Ổ đĩa mặc định của Render ở gói miễn phí bị xóa mỗi lần deploy lại hoặc khi dịch vụ khởi động lại. Vì vậy backend dùng PostgreSQL qua biến `DATABASE_URL` (Neon, Supabase hoặc Render Postgres) để giữ nguyên hồ sơ người dùng qua các lần khởi động lại. Riêng ảnh người dùng đồng ý lưu trong `UPLOAD_DIR` trên gói miễn phí Render chỉ tồn tại trong vòng đời container hiện tại.

- Khi khởi động, backend tự tạo bảng nếu chưa có và nạp sẵn 3 hồ sơ demo (`demo-cong-an`, `demo-dau-tu`, `demo-an-toan`) cùng 2 link chia sẻ mẫu (`demo-share-cong-an`, `demo-share-het-han`) một cách an toàn, không ghi đè dữ liệu đã tồn tại.
- Hồ sơ mẫu (`is_demo = true`) từ chối thêm bằng chứng mới để tránh người dùng thử làm hỏng dữ liệu mẫu, nhưng vẫn cho phép tạo báo cáo giờ vàng và tạo link chia sẻ mới mà không sửa đổi trạng thái gốc.
- Nếu chạy thử nhanh ở máy cá nhân không bật Postgres, đặt `DATABASE_URL=sqlite:///./data/app.db` để dùng SQLite cục bộ.
- Một số gói Render Postgres miễn phí hết hạn sau 30 ngày, còn đợt chấm kết thúc ngày 11/12/2026 nên dùng Render Postgres mới tạo hoặc Neon và Supabase đều ổn định suốt kỳ thi.

### 4. Giới hạn tần suất theo IP

Các endpoint gọi AI (`POST /api/cases/{id}/evidence`, `POST /api/transfers/check`, `POST /api/transfers/{id}/answer`, `POST /api/cases/{id}/report`) được giới hạn mặc định 20 lượt mỗi phút trên một địa chỉ IP để tránh cạn hạn mức API key khi mở công khai cho giám khảo. Backend ưu tiên đọc `X-Forwarded-For` sau proxy của Render và trả `429 RATE_LIMITED` khi vượt ngưỡng.

## Kiểm tra sau khi deploy và mốc khóa code

Sau khi nối xong Vercel và Render, cần kiểm tra ba điều kiện trên điện thoại thật:

- Mở link Vercel thấy trang chủ hiển thị đúng, tải lại đường dẫn con như `/cases` hoặc `/about` không bị 404.
- Vào `/about` thấy đúng mã commit ngắn của bản dựng và bấm kiểm tra `/api/health` nhận HTTP 200 không lỗi CORS.
- Chạy `git log -p` kiểm tra lại lịch sử commit để chắc chắn không lọt API key hay mật khẩu.

Khóa code lúc 23:59 ngày 01/12/2026. Sau hạn nộp 23:59 ngày 03/12/2026 không sửa code và không deploy lại bản đang chạy ở link đã nộp. Giữ link hoạt động liên tục đến hết ngày 11/12/2026.
