# 05. Deploy lần đầu

Hạn: 23:59 ngày 26/11. Đọc `prompts/CONTEXT.md` trước. Cần có khung frontend (prompt 01–03) và khung FastAPI của Nguyễn Huy.

## Mục tiêu

Có link chạy thật trên mạng từ ngày 26/11 để cả đội test. Frontend lên Vercel, backend lên Render (hoặc AWS nếu BTC cấp tài nguyên AWS).

## Việc cần làm

1. Frontend trên Vercel:
   - Thư mục gốc của project là `frontend/`, lệnh build `npm run build`, thư mục xuất `dist`.
   - Thêm `frontend/vercel.json` rewrite mọi đường dẫn về `index.html` để tải lại trang ở `/cases/123` không bị 404.
   - Biến môi trường: `VITE_API_BASE_URL` trỏ tới backend, `VITE_USE_MOCK=false`.
2. Backend trên Render:
   - Web service, thư mục `backend/`, lệnh khởi động do Nguyễn Huy chốt (thường là `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
   - Thêm `render.yaml` ở gốc repo nếu tiện, để cấu hình nằm trong code.
   - Biến môi trường: API key của model, `ALLOWED_ORIGINS` (domain Vercel), các biến khác do Nguyễn Huy và Wuang cần. Chỉ đặt trong dashboard, không commit.
   - SQLite trên Render bị xóa mỗi lần deploy lại nếu không gắn ổ đĩa. Ghi chú vấn đề này cho Nguyễn Huy và đề xuất cách xử lý: gắn persistent disk, hoặc chuyển sang Postgres miễn phí, hoặc nạp lại dữ liệu demo mỗi lần khởi động.
3. CORS: chỉ cho phép domain Vercel và `http://localhost:5173`.
4. Thêm endpoint kiểm tra sức khỏe (`GET /api/health`) nếu backend chưa có, báo Nguyễn Huy để thêm.
5. Trên frontend, thêm một chỗ kín (ví dụ `/about`) hiện phiên bản build (mã commit ngắn) để biết link đang chạy bản nào.
6. Viết `docs/deploy.md`: link các môi trường, cách deploy, danh sách biến môi trường (chỉ tên, không có giá trị), ai giữ quyền truy cập dashboard.

## Xong khi

- Mở link Vercel trên điện thoại thật, trang chủ hiện, gọi được `GET /api/health` của backend mà không bị lỗi CORS.
- Không có secret nào trong lịch sử git (`git log -p` không có key).
