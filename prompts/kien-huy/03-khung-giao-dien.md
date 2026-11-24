# 03. Khung giao diện và điều hướng

Hạn: 23:59 ngày 25/11. Đọc `prompts/CONTEXT.md` trước. Cần xong prompt 01 và 02.

## Mục tiêu

Khung giao diện cho điện thoại, trông như một ví điện tử giả lập của đội, có 3 lối vào ứng với 3 checkpoint. Các màn hình bên trong để trống, prompt 07–09 sẽ làm.

## Việc cần làm

1. Bộ token thiết kế trong Tailwind (màu, cỡ chữ, bo góc, khoảng cách). Chọn một màu chủ đạo riêng của đội, không dùng màu hồng tím nhận diện của MoMo. Ba màu cho mức rủi ro (an toàn, cần kiểm tra, nguy hiểm) phải phân biệt được cả với người mù màu, nên luôn đi kèm biểu tượng và chữ để người dùng không phải đoán qua màu.
2. Cỡ chữ thân bài tối thiểu 16 px, nút bấm cao tối thiểu 48 px, độ tương phản đạt WCAG AA.
3. Bố cục chung: thanh trên có tên sản phẩm tạm "Ví An Tâm" (đội có thể đổi sau, nên để tên trong một hằng số), vùng nội dung, thanh điều hướng dưới.
4. Trang chủ ví giả lập: số dư giả, và 3 lối vào lớn:
   - "Hồ sơ nghi vấn": "Đang nói chuyện với người lạ? Kiểm tra trước khi tin."
   - "Chuyển tiền"
   - "Tôi vừa bị lừa": nút màu nổi bật, dẫn tới giờ vàng.
5. Route: `/`, `/cases`, `/cases/:id`, `/transfer`, `/help` (giờ vàng), `/share/:token`, `/ops`. Mỗi route tạm hiện tiêu đề và dòng "Đang làm".
6. Component dùng chung: nút, thẻ, nhãn mức rủi ro, khung đang tải (skeleton), khung báo lỗi có nút thử lại, trạng thái trống.
7. Một dòng chú thích nhỏ ở chân trang: "Sản phẩm dự thi, không phải ứng dụng của ngân hàng hay ví điện tử nào."

## Lưu ý

- Thiết kế ở khổ 390 px trước, kiểm tra cả 360 px và 430 px. Trên máy tính, giữ khung nội dung rộng tối đa khoảng 480 px ở giữa màn hình.
- Hiệu ứng chuyển cảnh nhẹ, tôn trọng `prefers-reduced-motion`.

## Xong khi

- Bấm qua được hết các route trên điện thoại giả lập của trình duyệt, không có chữ tràn hay cuộn ngang.
- `npm run build` không lỗi.
