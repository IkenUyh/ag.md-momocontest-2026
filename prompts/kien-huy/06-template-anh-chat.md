# 06. Template ảnh chat và script dựng ảnh hàng loạt

Hạn: 23:59 ngày 26/11. Đọc `prompts/CONTEXT.md` trước.

## Mục tiêu

Wuang và Nguyễn Huy cần nhiều ảnh chụp màn hình chat để làm bộ test. Phần tự dựng được viết dưới dạng văn bản. Script này biến mỗi file văn bản thành một ảnh PNG trông giống ảnh chụp màn hình chat trên điện thoại.

## Việc cần làm

1. Đặt trong `tools/chat-render/`.
2. Định dạng file đầu vào (thống nhất với Wuang, ghi vào `tools/chat-render/README.md`), ví dụ:

   ```
   style: zalo-like
   contact: Anh Minh
   time: 09:14
   ---
   other: Chào em, anh bên bộ phận chăm sóc khách hàng
   me: Dạ anh cần gì ạ
   other: Đơn hàng của em bị lỗi, bên anh hoàn tiền nhé
   ```

   Có thể có dòng ngày giữa đoạn chat, tin nhắn chứa link, số tiền, và tin nhắn dạng ảnh đơn giản (khung xám ghi "[Hình ảnh]").
3. Template HTML và CSS với 3 kiểu: `zalo-like`, `messenger-like`, `sms-like`. Chỉ gợi bố cục chung của ứng dụng chat (bong bóng hai bên, thanh trên có tên liên hệ, giờ). Không dùng logo, icon hay tên thương hiệu thật.
4. Script dựng ảnh bằng Playwright (Node hoặc Python, chọn một): đọc tất cả file `.txt` trong một thư mục, xuất PNG khổ điện thoại (390 px rộng, hệ số pixel 2 hoặc 3) vào thư mục đích, giữ nguyên tên file. Tùy chọn thêm nhiễu nhẹ cho giống ảnh chụp thật: thanh trạng thái điện thoại, giờ, pin.
5. Lệnh chạy một dòng, ví dụ `npm run render -- ai/testset/text ai/testset/images`.
6. Kèm 3 file mẫu và ảnh kết quả để mọi người xem.

## Xong khi

- Chạy lệnh trên 3 file mẫu ra 3 ảnh đọc rõ chữ tiếng Việt có dấu.
- Đoạn chat dài hơn một màn hình thì ảnh cao hơn (chụp hết), không bị cắt.
- Gửi link pull request cho Wuang.
