# Số liệu AI gửi người làm slide (cập nhật 02/12)

**Số chính thức chạy ngày 02/12 qua link deploy.** Bản này để dựng khung slide, chưa phải số cuối.

## Hệ thống

- Model: `gemini-4-hydrogen` của Google (đa phương thức), gọi thẳng Gemini API chính thức bằng key trả tiền, không tự train. Trước 02/12 đi qua dịch vụ trung gian trammay, đã ngừng.
- Đội tự xây: thư viện kịch bản lừa đảo Việt Nam theo từng bước, luật cứng, cách ghép các bước, bộ test và bộ đo.
- Bước tiếp theo lấy từ thư viện kịch bản, **không do model viết**.

## Độ chính xác (đo 02/12 trên EC2, model chính thức, có che số trong ảnh, `bench/KET_QUA.md`)

| Chỉ số | Kết quả |
|---|---|
| Ảnh chat: đúng lừa hay thường | 67/67 |
| Bắt được lừa đảo / báo nhầm tin thường | 27/27, 0/40 |
| Đúng kịch bản / đúng bước | 17/17, 16/17 |
| Chiêu ngoài thư viện, vẫn phát hiện | 10/10 |
| Chuyển tiền: phát hiện / báo oan | 18/18, 1/12 |
| Thời gian mỗi ảnh P50 / P95 | 5,1s / 10,0s |
| Thời gian mỗi lượt chuyển tiền P50 / P95 | 2,8s / 4,3s |

Đo thêm cùng ngày, **trước** khi che số trong ảnh (`testset/README.md`): dự đoán bước 50/56, chống chèn lệnh 12/12, ảnh lừa đảo thật 14/15, báo động giả 0/7.

Phải ghi kèm trên slide: phần lớn mẫu tự dựng (AI soạn), nhãn chưa được người khác đọc lại; ảnh thật chỉ có 16 và chỉ chấm lừa hay không; prompt chuyển tiền từng được chỉnh theo chính bộ tình huống.

## Token và chi phí

Đo sáng 02/12 bằng `gemini-4-hydrogen` qua Gemini API chính thức, `LLM_REASONING_EFFORT=low`, chạy `python ai/bench/compare.py gemini-4-hydrogen` trong container backend trên EC2 (có che số trong ảnh). "Ra" gồm cả token suy luận, vì Google tính tiền phần này theo giá token ra.

| Việc | Vào | Ra | Số lượt đo |
|---|---|---|---|
| Đọc ảnh chat | 4.605 | 787 | 30 |
| Tổng hợp hồ sơ | 4.655 | 1.139 | 27 |
| Câu hỏi chuyển tiền | 954 | 388 | 30 |
| Lời văn đơn tố giác | 434 | 909 | 7 |

Để so sánh, số đo ngày 29/11 bằng `flash-low` qua trammay:

| Việc | Vào | Ra |
|---|---|---|
| Đọc ảnh chat | 7.282 | 1.016 |
| Tổng hợp hồ sơ | 7.334 | 954 |
| Câu hỏi chuyển tiền | 3.181 | 114 |
| Lời văn đơn tố giác | 2.461 | 327 |

Cách đọc:

- Token vào giảm khoảng 2.000–2.700 mỗi lượt vì không còn phần token nền trammay tự chèn (xem `bench/KET_QUA.md`). Prompt của ứng dụng không đổi.
- Token ra của chuyển tiền và đơn tố giác cao hơn trước vì có token suy luận. Câu trả lời thấy được vẫn ngắn.
- Ở bước chuyển tiền và đơn tố giác, mọi lượt đều trả JSON đúng ngay lần đầu (30/30, 7/7). 2 chi tiết trong đơn bị bộ kiểm tra đánh dấu là không có trong hội thoại gốc, cần đọc lại trước khi lấy làm ví dụ trên slide.

Chi phí một lượt = (token vào × giá vào + token ra × giá ra) / 1.000.000. Lấy giá `gemini-4-hydrogen` ở trang giá Gemini API hoặc trong mục Billing của Google Cloud, rồi điền vào.

## Không được nói trên slide

- "Độ chính xác 100%".
- Dự đoán bước tiếp theo "đúng X%" theo nghĩa kẻ gian làm đúng như đoán.
- "Che mọi số trước khi gửi AI": OCR có thể sót.
