# 12. Đóng gói mã nguồn để nộp

Hạn: 03/12, nộp sớm trước 23:59. Đọc `prompts/CONTEXT.md` trước.

## Việc cần làm

1. Kiểm tra `README.md` ở gốc đủ các mục đề yêu cầu: cách chạy, công nghệ sử dụng, tài sản có sẵn, thư viện mã nguồn mở, công cụ AI đã dùng (cả model trong sản phẩm lẫn công cụ AI dùng để viết code), nguồn dữ liệu của bộ test và những gì đã che. Thiếu mục nào thì báo người phụ trách phần đó, không tự bịa nội dung.
2. Tạo file `.zip` từ đúng tag `v1.0-submit` bằng `git archive`, để zip chỉ chứa file đã commit:

   ```
   git archive --format=zip --output=ma-nguon-v1.0-submit.zip v1.0-submit
   ```

3. Kiểm tra trong zip:
   - Không có `.env`, API key, `node_modules`, `.venv`, file cơ sở dữ liệu, ảnh thật chưa che.
   - Có đủ `frontend/`, `backend/`, `ai/`, `docs/`, `README.md`.
4. Giải nén zip ra một thư mục tạm và làm theo README để chạy thử. Nếu không chạy được theo README thì sửa README (sửa tài liệu được, không sửa code sau khi khóa).
5. Gửi file zip cho người phụ trách nộp bài, kèm mã commit của tag.

## Xong khi

- Có file zip, giải nén chạy được theo README.
- Mã commit trong zip trùng với bản đang chạy trên link (xem trang `/about` của frontend).
