# Bối cảnh dự án

File này dành cho agent viết code (Antigravity, Claude Code hoặc công cụ tương tự). Mỗi prompt trong thư mục `prompts/` đều yêu cầu đọc file này trước.

## Cuộc thi

- MoMo Tech Contest 2026, đề "Imagine the Future Workspace (Human Centered. AI Powered)". Sản phẩm thuộc hai chủ đề Chống lừa đảo và Trợ lý AI.
- Sản phẩm phải chạy online. Giám khảo tự mở link và dùng thử trên điện thoại, không cần máy của đội.
- AI phải là thành phần cốt lõi của sản phẩm.
- Hạn nộp bài 23:59 ngày 03/12/2026. Code khóa lúc 23:59 ngày 01/12. Sau hạn nộp không được sửa code hay deploy lại bản đang chạy ở link đã nộp. Link phải chạy liên tục đến hết ngày 11/12/2026.
- README phải khai báo cách chạy, công nghệ, tài sản có sẵn, thư viện mã nguồn mở và công cụ AI đã dùng (kể cả công cụ AI dùng để viết code).

## Sản phẩm

Hệ thống chống lừa đảo cho người dùng ví điện tử, gồm 3 checkpoint dọc hành trình một vụ lừa đảo. Cả 3 nối với nhau bằng một "hồ sơ nghi vấn".

1. Checkpoint 1, hồ sơ nghi vấn. Người dùng mở hồ sơ cho một người lạ và thêm dần bằng chứng: ảnh chụp chat, văn bản, link, mã QR. AI dựng dòng thời gian, nhận ra kịch bản lừa đảo, cho biết đang ở bước nào, đoán bước tiếp theo, trích câu đáng ngờ kèm chiêu thao túng và gợi ý câu hỏi để người dùng tự kiểm chứng.
2. Checkpoint 2, lúc chuyển tiền. Màn hình chuyển tiền mô phỏng. Luật cứng xét giao dịch trước. Giao dịch bình thường đi thẳng. Giao dịch có dấu hiệu rủi ro thì trợ lý AI hỏi chuyện tối đa 3 câu ("Bạn chuyển khoản này cho ai, để làm gì?"). Nếu đáng ngờ thì xin ảnh chụp chat và tự mở hồ sơ. Người dùng luôn được tự quyết chuyển hay hủy, hệ thống không chặn cứng.
3. Checkpoint 3, giờ vàng sau khi bị lừa. Danh sách việc cần làm ngay theo thứ tự, đơn tố giác soạn sẵn từ hồ sơ, link tóm tắt gửi người thân, và một trang danh sách hồ sơ cho đội vận hành chống gian lận.

## Phân công và thư mục

- `frontend/`: Kiến Huy (FE và DevOps). React, Vite, TypeScript.
- `backend/`: Nguyễn Huy. Python, FastAPI, SQLite.
- `ai/`: Wuang. Module Python với các hàm `analyze_evidence`, `transfer_check`. Hàm `draft_report` do Nguyễn Huy viết trong backend.
- `ai/scenarios/`: thư viện 6 kịch bản lừa đảo dạng JSON, chia theo từng bước.
- `docs/api-contract.md`: hợp đồng API giữa FE và BE.

## API của backend

- `POST /api/cases`: tạo hồ sơ.
- `GET /api/cases`, `GET /api/cases/{id}`: danh sách hồ sơ, chi tiết kèm dòng thời gian.
- `POST /api/cases/{id}/evidence`: thêm bằng chứng, trả về phân tích mới.
- `POST /api/transfers/check`: bắt đầu kiểm tra giao dịch.
- `POST /api/transfers/{id}/answer`: gửi câu trả lời, nhận câu hỏi tiếp theo hoặc kết luận.
- `POST /api/cases/{id}/report`: hướng dẫn giờ vàng và đơn tố giác.
- `POST /api/cases/{id}/share`, `GET /api/share/{token}`: link tóm tắt cho người thân.
- `GET /api/ops/cases`: danh sách hồ sơ cho đội vận hành.

Hình dạng dữ liệu chi tiết nằm trong `docs/api-contract.md`. Khi file đó và prompt khác nhau, file đó đúng.

## Quy tắc bắt buộc

- Không đưa API key hay secret vào code. Đọc từ biến môi trường và có file `.env.example`.
- Không dùng logo, tên sản phẩm hay giao diện sao chép của MoMo, Zalo, Facebook hoặc ngân hàng thật. Giao diện ví là ví giả lập của đội.
- Toàn bộ chữ trên giao diện bằng tiếng Việt. Người dùng có thể là người lớn tuổi: chữ to, độ tương phản cao, nút bấm rộng, lời lẽ bình tĩnh và dễ hiểu.
- Ảnh của người dùng chỉ được lưu khi họ đồng ý, và giao diện phải nói rõ điều này.
- Sản phẩm không thu tiền và không hứa lấy lại tiền. Chỉ hướng dẫn tới kênh chính thức (ví, ngân hàng, công an).
- Dữ liệu demo và dữ liệu test không chứa thông tin cá nhân thật chưa che.
- Thiết kế cho điện thoại trước (rộng 360–430 px), vẫn dùng được trên máy tính.
