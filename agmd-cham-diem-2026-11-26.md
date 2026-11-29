# ag.md: chấm thử theo 3 tiêu chí, 26/11/2026

Thể lệ chỉ nêu 3 tiêu chí (Sáng tạo / Chất lượng & mức độ hoàn thiện / Tiềm năng tác động), không công bố trọng số hay thang điểm. Điểm dưới đây là ước lượng của mentor, chia đều mỗi tiêu chí 10 điểm, dựa trên repo trên máy (commit 127dc8a) và các doc trong Project. Chưa kiểm tra được link Vercel/Render vì máy không có mạng ra ngoài.

| Tiêu chí | Hiện tại | Nếu làm xong P0 | Lý do chính |
|---|---|---|---|
| Sáng tạo | 6 | 8 | Ý "đọc ngữ cảnh chat trước giao dịch, kẻ gian đang ở bước 3/5" hay, nhưng ít nhất 3 đội công khai làm giống. Phần riêng nhất (CP2 hỏi dựa trên hồ sơ) chưa làm. |
| Chất lượng & hoàn thiện | 4 | 7–8 | CP1 có AI thật, xử lý đầu ra chặt. CP2 là mock và trả 503 ở chế độ thật. Render Free ngủ, SQLite mất dữ liệu khi restart. README còn 5 mục "Cập nhật sau". Đánh giá AI mới có 5 mẫu. |
| Tiềm năng tác động | 5 | 7 | Hợp hệ sinh thái MoMo, có giờ vàng và link người thân. Chưa nêu đối tượng người dùng, chưa có số liệu về vấn đề kèm nguồn, chưa có câu chuyện tích hợp vào MoMo. |
| Tổng | 15/30 | 22–23/30 | |

Với hội đồng toàn CTO, Head of AI, Research Scientist, bản hiện tại khó vào Top 5. Lý do lớn nhất là thiếu bằng chứng: tính năng chính hỏng, chưa có số đo.

## Cải thiện theo tiêu chí

### Chất lượng & hoàn thiện (kéo điểm nhiều nhất)
1. P0, Nguyễn Huy: CP2 gọi LLM thật. Đầu vào là kịch bản và bước của hồ sơ, câu kiểm chứng trong thư viện, thông tin giao dịch. Đầu ra 2–3 câu hỏi riêng cho ca đó, kiểm schema như CP1. LLM lỗi thì rơi về luật và ghi rõ "đang dùng luật dự phòng". Gỡ 503.
2. P0, Kiến Huy: hạ tầng luôn bật bằng tài nguyên AWS được cấp (hoặc tối thiểu keep-alive ping /api/health), DB bền (Postgres/RDS hoặc Supabase). Thử đúng link nộp trên điện thoại dùng 4G.
3. P0, Wuang: bộ đánh giá khoảng 80 mẫu. 6 kịch bản × 8 mẫu lừa đảo, cộng khoảng 30 tin bình thường dễ nhầm (người nhà mượn tiền thật, shipper thật, tuyển dụng thật). Báo cáo: đúng kịch bản, đúng bước, recall, tỉ lệ báo động nhầm, độ trễ p50/p95 đo trên link deploy. Chạy một lượt duy nhất ngày 02/12, số nào lấy số đó.
4. P0, cả nhóm: README đủ các mục thể lệ bắt buộc (cách chạy BE/AI, công nghệ, tài sản có sẵn, thư viện OSS, model trong sản phẩm, công cụ AI viết code, nguồn dữ liệu). Điền nguồn cho 2 kịch bản còn "Cần bổ sung". Gỡ mock không khớp (`dau-tu-sinh-loi`, dict `PLANNED`).
5. P1, Kiến Huy: thanh dẫn đường demo "Bước n/4" trên giao diện, dữ liệu mẫu gắn nhãn "MẪU MÔ PHỎNG", tách phiên theo thiết bị.

### Sáng tạo (một điểm khác biệt, chứng minh được)
- Killer feature đề xuất: "dự đoán rồi thành sự thật". Ở CP1, hệ thống lấy bước tiếp theo trực tiếp từ `steps[index+1]` trong thư viện (P1, Wuang), không để LLM tự viết. Khi người dùng sang CP2 chuyển tiền, màn hình nối lại: "Lúc 14:02 mình đã báo họ sẽ đòi chuyển tiền để xác minh. Đây là bước đó." Rồi hỏi đúng những câu kẻ gian khó trả lời. Đối thủ đọc ảnh chat lúc chuyển tiền, ag.md mang theo dự đoán từ trước.
- Không làm thêm: đồ thị ví, nhiều agent tranh biện, extension, giọng nói. Mấy thứ đó đối thủ đã có, ag.md làm muộn sẽ chỉ bằng hoặc kém.

### Tiềm năng tác động
- Chọn một đối tượng chính và ghi ngay slide 1–2 (ví dụ người dùng ví có con cái hoặc người thân cùng dùng MoMo, vì link người thân là một phần của sản phẩm).
- Số liệu thiệt hại lừa đảo ở Việt Nam có dẫn nguồn chính thống (Bộ Công an, NCSC, báo chí lớn), không ước lượng.
- Một slide về tích hợp MoMo: CP1 là mục trong app, CP2 nằm trước nút xác nhận chuyển, CP3 nối với đội vận hành. Kèm chi phí mỗi lượt phân tích tính từ token thật.
- Quyền riêng tư: gọi model qua Bedrock ap-southeast-1 hoặc che PII trước khi gửi, ghi trong README và slide.

## Lịch
- 27/11: xác nhận đăng ký đủ 3 người trước 23:59.
- 27–30/11: làm P0. 30/11 là hạn cuối cho tính năng mới.
- 01/12: khóa code.
- 02/12: chạy eval, quay video 3 phút, làm tờ A4.
- 03/12: nộp, kiểm lại link sau khi nộp.
