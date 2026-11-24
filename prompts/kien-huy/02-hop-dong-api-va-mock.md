# 02. Hợp đồng API và dữ liệu giả

Hạn: 23:59 ngày 25/11. Đọc `prompts/CONTEXT.md` trước.

## Mục tiêu

Viết bản nháp hợp đồng API để Kiến Huy chốt với Nguyễn Huy (BE) và Wuang (AI). Frontend phải làm được giao diện ngay bằng dữ liệu giả, không chờ backend.

Nếu trong repo đã có schema đầu ra của AI do Wuang viết (tìm trong `ai/`), dùng đúng tên trường của Wuang cho phần phân tích và ghi chú điều đó trong hợp đồng.

## Việc cần làm

1. Viết `docs/api-contract.md`, đầu file ghi "Bản nháp, cần Nguyễn Huy và Wuang xác nhận". Với từng endpoint trong `prompts/CONTEXT.md`, ghi phương thức, đường dẫn, request, response mẫu bằng JSON và các mã lỗi. Hình dạng dữ liệu đề xuất (dùng nếu chưa có schema của Wuang):
   - `RiskLevel`: `"safe" | "check" | "danger"` (An toàn, Cần kiểm tra, Nguy hiểm).
   - `Case`: `id`, `title` (ví dụ "Người tự xưng công an"), `channel` (`zalo | messenger | sms | call | other`), `created_at`, `risk_level`, `scenario` (có thể null), `current_step` (có thể null), `evidence` (mảng `Evidence`).
   - `Evidence`: `id`, `kind` (`image | text | link | qr`), `created_at`, `preview` (đoạn văn bản ngắn hoặc URL ảnh nếu người dùng đồng ý lưu), `analysis` (`Analysis`).
   - `Analysis`: `messages` (mảng `{sender: "me" | "other", text}`), `entities` (`amounts`, `accounts`, `links`, `phones`), `scenario` (`{id, name, confidence}` hoặc null), `current_step` (`{index, total, name}` hoặc null), `next_step_prediction` (chuỗi hoặc null), `flagged_sentences` (mảng `{quote, tactic, explanation}`), `risk_level`, `advice` (mảng chuỗi), `verification_question` (chuỗi), `link_checks` (mảng `{url, verdict, reason}`).
   - `POST /api/transfers/check` nhận `{amount, recipient_name, recipient_account, note, case_id?}` và trả `{transfer_id, status: "pass" | "question" | "verdict", question?, verdict?}`. `verdict` gồm `risk_level`, `scenario`, `explanation`, `request_screenshot` (boolean), `case_id` (hồ sơ tự mở, có thể null).
   - `POST /api/transfers/{id}/answer` nhận `{answer}` và trả cùng dạng như trên.
   - `Report`: `golden_hour_steps` (mảng `{order, title, detail, contact?}`), `complaint_text`, `ops_summary`.
   - Share: `POST` trả `{token, url}`, `GET` trả bản tóm tắt chỉ gồm kịch bản, mức rủi ro, các câu đáng ngờ và lời khuyên, không có ảnh.
   - Lỗi: `{error: {code, message}}`, `message` bằng tiếng Việt để hiện thẳng lên giao diện.
2. `frontend/src/api/types.ts`: kiểu TypeScript khớp hợp đồng.
3. `frontend/src/api/client.ts`: các hàm gọi API có kiểu rõ ràng, đọc `VITE_API_BASE_URL`. Khi `VITE_USE_MOCK=true`, các hàm trả dữ liệu giả với độ trễ 600–1500 ms để giao diện có trạng thái đang tải giống thật.
4. `frontend/src/api/mocks/`: dữ liệu giả tiếng Việt cho ít nhất:
   - một hồ sơ giả công an đang ở bước 3/5, có 2 bằng chứng
   - một hồ sơ lừa đầu tư kéo dài nhiều ngày
   - một tin nhắn bình thường được đánh giá an toàn
   - một luồng chuyển tiền đi thẳng, một luồng bị hỏi 2 câu rồi kết luận nguy hiểm
   - một báo cáo giờ vàng
   Tên người, số điện thoại, số tài khoản đều là giả và trông rõ là giả (ví dụ `0900 000 001`).

## Xong khi

- `npm run build` không lỗi kiểu.
- Một trang thử tạm gọi được mọi hàm trong `client.ts` ở chế độ mock.
- Báo lại các điểm trong hợp đồng cần Nguyễn Huy và Wuang quyết định.
