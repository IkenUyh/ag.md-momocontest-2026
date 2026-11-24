# 08. Checkpoint 2: chuyển tiền và hỏi chuyện

Hạn: 23:59 ngày 29/11. Đọc `prompts/CONTEXT.md` và `docs/api-contract.md` trước.

## Mục tiêu

Màn hình chuyển tiền của ví giả lập, có trợ lý AI hỏi chuyện khi giao dịch có dấu hiệu rủi ro. Đây là phần giám khảo sẽ demo nhiều nhất, nên luồng phải mượt và rõ.

## Màn hình

1. Form chuyển tiền (`/transfer`): người nhận (tên, số tài khoản, ngân hàng chọn từ danh sách giả), số tiền (định dạng có dấu chấm phân cách hàng nghìn, gợi ý nhanh vài mức), nội dung. Nút "Chuyển tiền".
2. Bấm chuyển thì gọi `POST /api/transfers/check`:
   - `pass`: sang màn hình chuyển thành công (giả lập).
   - `question`: mở khung chat với trợ lý. Trợ lý nói một câu mở đầu giải thích vì sao hỏi ("Khoản này lớn và người nhận mới, cho mình hỏi nhanh một chút nhé"), rồi đặt câu hỏi. Người dùng gõ trả lời hoặc chọn câu trả lời gợi ý nếu API có trả về. Mỗi câu trả lời gọi `POST /api/transfers/{id}/answer`. Có chỉ báo "đang soạn".
   - `verdict`: màn hình kết luận.
3. Màn hình kết luận:
   - Nhãn mức rủi ro, tên kịch bản nếu có, lời giải thích dễ hiểu.
   - Nếu `request_screenshot` là true: nút "Gửi ảnh tin nhắn để kiểm tra kỹ hơn", mở luồng thêm bằng chứng của prompt 07 trong hồ sơ vừa tự mở.
   - Các nút: "Hủy giao dịch", "Gửi cho người thân xem trước", "Vẫn chuyển tiền". Nút vẫn chuyển luôn có, nhưng khi rủi ro cao thì cần xác nhận thêm một bước ("Tôi đã hiểu rủi ro").
4. Có thể bỏ qua hỏi chuyện bằng nút nhỏ "Bỏ qua", đi thẳng tới màn hình kết luận với thông tin hiện có. Người dùng không bị ép trả lời.

## Dữ liệu demo

- Thêm sẵn 2 người nhận trong danh bạ giả: một người quen (chuyển là đi thẳng) và một tài khoản lạ.
- Một nút ẩn hoặc tham số URL (`/transfer?demo=police`) điền sẵn tình huống giả công an để demo nhanh trên sân khấu.

## Xong khi

- Chạy được 3 nhánh `pass`, `question` rồi `verdict`, và `verdict` có xin ảnh rồi sang hồ sơ, ở cả mock và API thật.
- Hỏi chuyện không quá 3 câu trên giao diện, kể cả khi API trả về nhiều hơn.
