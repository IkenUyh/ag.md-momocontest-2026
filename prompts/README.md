# Prompt cho agent viết code

Mỗi file là một prompt dán vào agent (Antigravity, Claude Code hoặc công cụ tương tự), chạy trong thư mục gốc của repo. Agent cần đọc `prompts/CONTEXT.md` trước, và mọi prompt đều nhắc việc này.

Chạy theo thứ tự số trong tên file. Hạn chót của từng việc ghi ở đầu mỗi prompt. Sau mỗi prompt, tự kiểm tra kết quả theo mục "Xong khi" trước khi commit.

## Kiến Huy (FE và DevOps)

| File | Việc | Hạn |
|---|---|---|
| `kien-huy/01-khoi-tao-repo.md` | Khung monorepo, quy ước, khung frontend | 24/11 |
| `kien-huy/02-hop-dong-api-va-mock.md` | Bản nháp hợp đồng API, kiểu dữ liệu, dữ liệu giả | 25/11 |
| `kien-huy/03-khung-giao-dien.md` | Khung giao diện điện thoại, điều hướng 3 lối vào | 25/11 |
| `kien-huy/04-kich-ban-lua-dao.md` | 2 kịch bản: hoàn tiền hoặc đơn hàng ảo, trúng thưởng | 25/11 |
| `kien-huy/05-deploy-lan-dau.md` | Deploy FE lên Vercel, BE lên Render | 26/11 |
| `kien-huy/06-template-anh-chat.md` | Template ảnh chat và script dựng ảnh hàng loạt | 26/11 |
| `kien-huy/07-checkpoint-1-ho-so.md` | Màn hình hồ sơ nghi vấn | 28/11 |
| `kien-huy/08-checkpoint-2-chuyen-tien.md` | Màn hình chuyển tiền và hỏi chuyện | 29/11 |
| `kien-huy/09-checkpoint-3-gio-vang.md` | Giờ vàng, trang người thân, trang đội vận hành | 30/11 |
| `kien-huy/10-hoan-thien-va-deploy-cuoi.md` | Hoàn thiện, thử trên điện thoại, deploy cuối | 01/12 |
| `kien-huy/11-giu-he-thong-chay.md` | Giữ link chạy đến hết 11/12 | 01/12 |
| `kien-huy/12-dong-goi-nop-bai.md` | Đóng gói mã nguồn .zip | 03/12 |
