# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Người dùng ví điện tử ở mọi độ tuổi, trong đó có người lớn tuổi ít rành công nghệ. Họ đang nói chuyện với một người lạ qua mạng (Zalo, Messenger, SMS, cuộc gọi), sắp chuyển tiền theo yêu cầu của người đó, hoặc vừa nhận ra mình bị lừa. Việc họ cần làm: biết người kia có đang lừa mình không, quyết định có chuyển tiền hay không, và nếu đã mất tiền thì biết phải làm gì ngay.

Giám khảo MoMo Tech Contest 2026 tự mở link và dùng thử trên điện thoại. Họ là người xem thử, không phải người dùng mà sản phẩm thiết kế cho.

## Product Purpose

Hệ thống chống lừa đảo cho người dùng ví điện tử, gồm 3 checkpoint nối với nhau bằng một "hồ sơ nghi vấn":

- Hồ sơ nghi vấn: người dùng thêm dần ảnh chụp chat, văn bản, link, mã QR của một người lạ. AI dựng dòng thời gian, nhận ra kịch bản lừa đảo, cho biết đang ở bước nào, đoán bước tiếp theo, trích câu đáng ngờ kèm chiêu thao túng và gợi ý câu hỏi để tự kiểm chứng.
- Lúc chuyển tiền: luật cứng xét trước, giao dịch bình thường đi thẳng. Giao dịch rủi ro thì trợ lý AI hỏi tối đa 3 câu, có câu trả lời gợi ý. Nếu đáng ngờ thì xin ảnh chụp chat và tự mở hồ sơ.
- Giờ vàng sau khi bị lừa: danh sách việc cần làm ngay theo thứ tự, đơn tố giác soạn sẵn từ hồ sơ, link tóm tắt gửi người thân, trang danh sách hồ sơ cho đội vận hành chống gian lận.

Thành công là người dùng dừng lại kịp trước khi chuyển tiền cho kẻ lừa đảo, hoặc làm đúng việc trong giờ đầu sau khi bị lừa.

## Positioning

Ba điểm chặn nối bằng một hồ sơ chung: bằng chứng gom từ lúc trò chuyện được dùng lại khi chuyển tiền và khi tố giác. AI là thành phần cốt lõi, đọc cả cuộc trò chuyện theo kịch bản lừa đảo nhiều bước, không chỉ chấm điểm một giao dịch.

## Operating Context

- Chạy online trên trình duyệt điện thoại, không cài đặt, không đăng nhập. Mỗi trình duyệt có một mã thiết bị ngẫu nhiên.
- Giao diện ví là ví giả lập của đội, tên tạm "Ví An Tâm". Số dư và giao dịch là giả.
- Người dùng thường đang căng thẳng hoặc bị hối thúc khi mở sản phẩm.

## Capabilities and Constraints

- Người dùng luôn được tự quyết chuyển hay hủy, không chặn cứng.
- Không thu tiền, không hứa lấy lại tiền. Chỉ hướng dẫn tới kênh chính thức (ví, ngân hàng, công an).
- Ảnh của người dùng chỉ được lưu khi họ đồng ý, giao diện nói rõ điều này.
- Không dùng logo, tên sản phẩm hay giao diện sao chép của MoMo, Zalo, Facebook hoặc ngân hàng thật.
- Toàn bộ chữ trên giao diện bằng tiếng Việt.
- Thiết kế cho điện thoại trước (rộng 360–430 px), vẫn dùng được trên máy tính.
- Ba mức rủi ro: an toàn, cần kiểm tra, nguy hiểm (`safe`, `check`, `danger`).

## Brand Commitments

- Tên tạm "Ví An Tâm", có thể đổi, nên để trong một hằng số.
- Màu chủ đạo riêng của đội, không dùng màu hồng tím của MoMo.
- Xưng "bạn", giọng nhẹ nhàng, bình tĩnh, dễ hiểu. Ví dụ đã có: "Bạn kiểm tra mạng rồi thử lại nhé."
- Chân trang ghi: "Sản phẩm dự thi, không phải ứng dụng của ngân hàng hay ví điện tử nào."
- Giao diện đi theo quy ước quen thuộc của ví và app ngân hàng Việt Nam (tham chiếu MoMo, ZaloPay, app ngân hàng VN): đầu trang màu thương hiệu, thẻ số dư trắng, hàng ô tác vụ có biểu tượng, banner, thanh điều hướng dưới. Chỉ mượn bố cục và quy ước, không chép logo, màu hay giao diện của app nào. Người dùng chọn hướng này ngày 24/11/2026 vì hướng tự sáng tạo trông "giống AI".

## Evidence on Hand

- Dữ liệu demo và mock API trong `src/api/mocks/`, ảnh chat giả `public/mock/chat-cong-an.svg`.
- Chưa có số liệu thật, lời chứng thực hay đối tác. Không được bịa.
- Dữ liệu demo không chứa thông tin cá nhân thật chưa che.

## Product Principles

- Người dùng quyết định, sản phẩm chỉ giúp họ thấy rõ.
- Bình tĩnh hơn kẻ lừa đảo: không hối thúc, không dọa.
- Mức rủi ro luôn nói bằng chữ và biểu tượng, màu chỉ đi kèm.
- Một hồ sơ đi suốt ba checkpoint, người dùng không phải kể lại từ đầu.

## Accessibility & Inclusion

- WCAG AA về tương phản.
- Chữ thân bài tối thiểu 16 px, nút cao tối thiểu 48 px, vùng chạm rộng.
- Người mù màu đọc được mức rủi ro mà không cần đoán qua màu.
- Tôn trọng `prefers-reduced-motion`.
