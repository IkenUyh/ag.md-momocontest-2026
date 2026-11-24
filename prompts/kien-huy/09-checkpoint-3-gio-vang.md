# 09. Checkpoint 3: giờ vàng, trang người thân, trang đội vận hành

Hạn: 23:59 ngày 30/11. Đọc `prompts/CONTEXT.md` và `docs/api-contract.md` trước.

## 1. Giờ vàng (`/help` và `/help?case=:id`)

- Vào từ nút "Tôi vừa bị lừa" ở trang chủ hoặc từ một hồ sơ. Nếu vào từ trang chủ mà chưa có hồ sơ, hỏi nhanh vài câu (bị lừa qua kênh nào, đã chuyển bao nhiêu, chuyển lúc nào) rồi tạo hồ sơ.
- Gọi `POST /api/cases/{id}/report`. Hiện `golden_hour_steps` thành danh sách việc theo thứ tự, mỗi việc có ô đánh dấu đã làm. Việc có số điện thoại thì có nút gọi (`tel:`).
- Đơn tố giác: hiện toàn văn, nút sao chép, nút tải về dạng file văn bản. Ghi rõ người dùng cần đọc lại và tự ký, nộp ở cơ quan công an.
- Một khung cố định ở đầu trang: "Sản phẩm này không thu tiền và không hứa lấy lại tiền. Cẩn thận với người tự xưng có thể lấy lại tiền cho bạn, đó thường là lừa đảo lần hai."
- Giọng văn trấn an, không trách người dùng.

## 2. Trang người thân (`/share/:token`)

- Mở được trên điện thoại người khác mà không cần đăng nhập.
- Hiện tóm tắt: kịch bản, mức rủi ro, các câu đáng ngờ, lời khuyên, và một dòng gợi ý người thân nên gọi điện ngay cho người gửi link.
- Không hiện ảnh gốc và không hiện số tài khoản đầy đủ.
- Token hết hạn hoặc sai: trang báo lỗi lịch sự.

## 3. Trang đội vận hành (`/ops`)

- Bảng danh sách hồ sơ: thời gian, kịch bản, mức rủi ro, số tài khoản nhận (che bớt), số bằng chứng. Lọc theo mức rủi ro và kịch bản.
- Bấm vào một dòng thì mở `ops_summary` và dòng thời gian.
- Trên đầu trang ghi rõ đây là bản mô phỏng màn hình nội bộ cho đội vận hành chống gian lận.
- Trang này dùng trên máy tính là chính, vẫn xem được trên điện thoại.
- Không cần đăng nhập thật. Nếu muốn có, chỉ cần một mã truy cập đơn giản đọc từ biến môi trường.

## Xong khi

- Đi trọn từ một hồ sơ tới giờ vàng, sao chép đơn, mở link người thân trên một trình duyệt khác.
- Trang `/ops` hiện các hồ sơ demo và lọc được.
