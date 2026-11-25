# Tài liệu triển khai (Deploy)

Tài liệu này mô tả cách đưa frontend lên Vercel và backend lên Render để cả đội kiểm thử trực tuyến từ ngày 26/11/2026. Mọi đường dẫn môi trường bên dưới cần được cập nhật ngay sau khi tạo dịch vụ trên dashboard.

## Đường dẫn môi trường

- Frontend (Vercel): cập nhật sau khi tạo project trên Vercel (ví dụ `https://ag-md-momocontest.vercel.app`)
- Trang thông tin bản dựng: `<URL_VERCEL>/about`
- Backend (Render): cập nhật sau khi tạo Web Service trên Render (ví dụ `https://ag-md-momocontest-backend.onrender.com`)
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

Backend nằm trong thư mục `backend/`, viết bằng Python và FastAPI. File `render.yaml` ở gốc repo là cấu hình mẫu để tham khảo hoặc import nhanh qua Render Blueprint.

- Root Directory: `backend` (nếu backend import trực tiếp module trong thư mục `ai/` ở gốc repo thì bỏ Root Directory, chạy từ gốc repo và điều chỉnh lệnh build và start tương ứng)
- Runtime: `Python 3` (khuyến nghị Python 3.12)
- Region: `Singapore` (gần Việt Nam để giảm độ trễ)
- Build Command: `pip install -r requirements.txt` (thêm `&& pip install -r ../ai/requirements.txt` nếu backend dùng trực tiếp thư viện từ `ai/`)
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` (Nguyễn Huy chốt lại đúng đường dẫn module sau khi dựng khung FastAPI)
- Health Check Path: `/api/health`

Nếu ban tổ chức cấp hạ tầng AWS thì giữ nguyên danh sách biến môi trường, cấu hình CORS và endpoint `/api/health` như tài liệu này.

## Biến môi trường

Không ghi giá trị thật vào repo và không commit file `.env`. Chỉ nhập giá trị trực tiếp trên dashboard của Vercel và Render.

Frontend trên Vercel:

- `VITE_API_BASE_URL`: địa chỉ gốc của backend trên Render, không có dấu `/` ở cuối (ví dụ `https://ag-md-momocontest-backend.onrender.com`)
- `VITE_USE_MOCK`: đặt là `false` trên môi trường thật để frontend gọi backend thay vì dùng dữ liệu giả

Backend và AI trên Render:

- `ALLOWED_ORIGINS`: danh sách domain được phép gọi API qua CORS, phân tách bằng dấu phẩy, chỉ gồm domain Vercel của dự án và `http://localhost:5173`
- `LLM_API_KEY`: khóa API của model AI
- `LLM_BASE_URL`: địa chỉ endpoint gọi model AI
- `LLM_MODEL`: tên model AI sử dụng
- `DATABASE_URL`: chuỗi kết nối cơ sở dữ liệu (dùng khi chuyển sang PostgreSQL hoặc chỉ định đường dẫn file SQLite)
- Các biến khác phát sinh từ BE hoặc AI cần được Nguyễn Huy và Wuang bổ sung tên biến vào mục này trước khi deploy.

## Ghi chú cho Backend (Nguyễn Huy)

Hiện tại thư mục `backend/` mới có `README.md`, chưa có mã nguồn FastAPI. Khi dựng khung backend, cần có đủ ba phần sau để nối với frontend trên môi trường thật.

### 1. Endpoint kiểm tra trạng thái `GET /api/health`

Endpoint này chưa có trong `docs/api-contract.md`. Backend cần mở `GET /api/health` trả về HTTP 200 với JSON gọn như `{"status": "ok"}`. Render dùng đường dẫn này làm health check, còn frontend dùng để kiểm tra kết nối và CORS từ điện thoại.

### 2. Cấu hình CORS

Backend đọc biến `ALLOWED_ORIGINS` và chỉ cho phép đúng hai nguồn: domain Vercel của sản phẩm và `http://localhost:5173`. Cấu hình `CORSMiddleware` cần cho phép header `X-Device-Id`, `Content-Type`, `Accept` và các phương thức `GET`, `POST`, `OPTIONS`.

### 3. Lưu trữ SQLite trên Render

Ổ đĩa mặc định của Render ở gói miễn phí sẽ bị xóa sạch mỗi lần deploy lại hoặc khi dịch vụ khởi động lại sau thời gian nghỉ. Nếu dùng SQLite mặc định trên ổ đĩa này, dữ liệu sẽ mất sau mỗi lần cập nhật code. Ba cách xử lý để Nguyễn Huy lựa chọn:

- Nạp lại dữ liệu demo mỗi lần ứng dụng khởi động. Cách này giữ được gói miễn phí của Render và đảm bảo giám khảo luôn thấy các hồ sơ mẫu, nhưng hồ sơ người dùng tạo mới sẽ mất nếu dịch vụ bị deploy lại hoặc khởi động lại.
- Chuyển sang PostgreSQL miễn phí (Render Postgres, Supabase hoặc Neon) thông qua biến `DATABASE_URL`. Dữ liệu tồn tại bền vững qua mọi lần deploy mà không phát sinh chi phí.
- Gắn Persistent Disk trên Render để giữ file SQLite mà không cần đổi mã truy vấn. Cách này yêu cầu nâng dịch vụ lên gói trả phí của Render.

## Kiểm tra sau khi deploy và mốc khóa code

Sau khi nối xong Vercel và Render, cần kiểm tra ba điều kiện trên điện thoại thật:

- Mở link Vercel thấy trang chủ hiển thị đúng, tải lại đường dẫn con như `/cases` hoặc `/about` không bị 404.
- Vào `/about` thấy đúng mã commit ngắn của bản dựng và bấm kiểm tra `/api/health` nhận HTTP 200 không lỗi CORS.
- Chạy `git log -p` kiểm tra lại toàn bộ lịch sử commit để chắc chắn không lọt API key hay mật khẩu.

Khóa code lúc 23:59 ngày 01/12/2026. Sau hạn nộp 23:59 ngày 03/12/2026 không sửa code và không deploy lại bản đang chạy ở link đã nộp. Giữ link hoạt động liên tục đến hết ngày 11/12/2026.

