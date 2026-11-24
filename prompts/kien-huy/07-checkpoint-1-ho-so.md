# 07. Checkpoint 1: hồ sơ nghi vấn

Hạn: 23:59 ngày 28/11. Đọc `prompts/CONTEXT.md` và `docs/api-contract.md` trước. Làm trên dữ liệu giả trước, nối API thật khi backend sẵn sàng.

## Mục tiêu

Đây là màn hình giám khảo thấy AI làm việc rõ nhất. Người dùng phải hiểu ngay vì sao AI nghi ngờ, dựa trên câu nào.

## Màn hình

1. Danh sách hồ sơ (`/cases`): mỗi thẻ có tên hồ sơ, kênh, nhãn mức rủi ro, kịch bản nếu đã nhận ra, lần cập nhật gần nhất. Nút "Mở hồ sơ mới". Trạng thái trống có lời hướng dẫn ngắn.
2. Tạo hồ sơ: chỉ hỏi tên gọi người lạ và kênh liên lạc. Không bắt nhập gì khác.
3. Chi tiết hồ sơ (`/cases/:id`):
   - Đầu trang: nhãn mức rủi ro to, tên kịch bản, thanh tiến trình "Bước 3/5: [tên bước]".
   - Khối "Bước tiếp theo có thể là": lời đoán của AI, nổi bật.
   - Dòng thời gian các bằng chứng theo ngày, bằng chứng mới nhất ở trên.
   - Mỗi bằng chứng mở ra phần phân tích: các câu đáng ngờ trích nguyên văn, tô màu, kèm tên chiêu thao túng và giải thích. Trên ảnh, nếu không có tọa độ thì hiện danh sách câu bên dưới ảnh.
   - Khối "Hỏi lại họ câu này": câu hỏi kiểm chứng, có nút sao chép.
   - Danh sách lời khuyên.
   - Nút "Thêm bằng chứng", nút "Gửi cho người thân" (gọi API share, mở hộp chia sẻ của điện thoại qua Web Share API, máy không hỗ trợ thì sao chép link), nút "Tôi đã bị lừa" dẫn sang giờ vàng của hồ sơ này.
4. Thêm bằng chứng: 4 cách là tải ảnh (chọn nhiều ảnh, nén ảnh ở trình duyệt trước khi gửi, tối đa khoảng 1600 px cạnh dài), dán văn bản, dán link, quét QR bằng camera (dùng thư viện quét QR chạy trên web, có phương án chọn ảnh QR từ thư viện ảnh nếu không mở được camera).
   - Ô đánh dấu "Cho phép lưu ảnh vào hồ sơ", mặc định tắt, kèm một dòng giải thích.
   - Trong lúc chờ AI (có thể 5–15 giây), hiện các bước đang làm ("Đang đọc ảnh", "Đang so với các kịch bản lừa đảo") thay vì một vòng xoay trơn.

## Lưu ý

- Lời lẽ bình tĩnh, không dọa. Mức "Nguy hiểm" vẫn nói rõ người dùng nên làm gì tiếp.
- Lỗi mạng hoặc AI quá giờ: báo bằng tiếng Việt dễ hiểu, giữ lại bằng chứng người dùng vừa nhập để họ thử lại.

## Xong khi

- Chạy trọn từ tạo hồ sơ, thêm ảnh, xem phân tích, đến gửi người thân, ở chế độ mock và với API thật.
- Không cuộn ngang ở khổ 360 px.
- Kiểm tra bằng bàn phím và trình đọc màn hình ở mức cơ bản: nút có nhãn, ảnh có alt.
