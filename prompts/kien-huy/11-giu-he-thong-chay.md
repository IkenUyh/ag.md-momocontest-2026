# 11. Giữ hệ thống chạy đến hết 11/12

Làm xong trước 23:59 ngày 01/12. Đọc `prompts/CONTEXT.md` trước.

## Mục tiêu

Giám khảo có thể mở link bất cứ lúc nào từ 03/12 đến hết 11/12. Link chết hoặc chờ lâu là mất điểm "Chất lượng và mức độ hoàn thiện".

## Việc cần làm

1. Render gói miễn phí tắt server khi lâu không có truy cập, lần mở đầu có thể mất gần một phút. Chọn một trong hai cách và ghi lý do vào `docs/deploy.md`:
   - Nâng lên gói trả phí thấp nhất trong khoảng 03/12 đến 11/12.
   - Dùng dịch vụ ping định kỳ gọi `GET /api/health` vài phút một lần. Kiểm tra điều khoản của Render xem cách này có được phép không.
2. Theo dõi uptime (ví dụ UptimeRobot): kiểm tra cả trang frontend và `GET /api/health`, gửi cảnh báo qua email hoặc Telegram cho cả 3 người.
3. Đặt giới hạn chi tiêu trên tài khoản API của model, kèm cảnh báo khi dùng tới 50% và 80%.
4. Kiểm tra backend có giới hạn số lượt gọi theo IP (việc của Nguyễn Huy). Nếu chưa có thì báo ngay.
5. Viết `docs/runbook.md` ngắn: khi link chết thì làm gì, ai có quyền vào dashboard nào, cách khởi động lại dịch vụ mà không đổi code.

## Quy tắc sau 23:59 ngày 03/12

Thể lệ cấm sửa code hoặc cập nhật sản phẩm đang chạy tại link đã nộp. Sau mốc này chỉ được khởi động lại dịch vụ khi sập, không deploy commit mới, không đổi cấu hình làm thay đổi hành vi sản phẩm. Ghi rõ quy tắc này ở đầu `docs/runbook.md`.

## Xong khi

- Tắt thử backend thì cả 3 người nhận được cảnh báo.
- Mở link sau 1 giờ không ai truy cập, trang vẫn hiện trong vài giây.
