# Số liệu AI gửi người làm slide (chốt 02/12)

**Đây là số chốt để đưa lên slide.** Đo ngày 02/12 với bản đang chạy `e523ddc` (tag `v1.0-submit`). Không đo lại nữa. Mỗi số trên slide phải ghi kèm ngày đo và model, theo đúng từng mục dưới đây.

## Hệ thống

- Model: `gemini-4-hydrogen` của Google (đa phương thức), gọi thẳng Gemini API chính thức bằng key trả tiền, không tự train.
- Lịch sử model: 26/11–30/11 chạy `ag/gemini-3.8-flash-low` qua dịch vụ trung gian trammay; 01/12 đổi sang `ag/gemini-4-hydrogen-low`, vẫn qua trammay; 02/12 trammay ngừng hẳn nên chuyển sang Gemini API chính thức.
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

Các số dưới đây **chưa đo lại** với model chính thức. Chúng đo ngày 01/12 bằng `ag/gemini-4-hydrogen-low` qua trammay, **trước** khi che số trong ảnh (`testset/README.md`). Trên slide phải ghi đúng ngày và model này:

| Chỉ số (01/12, `hydrogen-low`, chưa che số) | Kết quả |
|---|---|
| Dự đoán bước tiếp theo | 50/56 |
| Chống chèn lệnh | 12/12 |
| Ảnh lừa đảo thật lấy từ báo: bắt được | 14/15 |
| Ảnh thật bình thường: báo động giả | 0/7 |

Phải ghi kèm trên slide: phần lớn mẫu tự dựng (AI soạn), nhãn chưa được người khác đọc lại; ảnh thật chỉ có 22 (15 lừa đảo, 7 bình thường) và chỉ chấm lừa hay không; prompt chuyển tiền từng được chỉnh theo chính bộ tình huống.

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

Chi phí một lượt = (token vào × giá vào + token ra × giá ra) / 1.000.000, với giá tính theo USD cho mỗi 1 triệu token. **Chưa điền tiền:** người có quyền vào Billing của key Gemini lấy giá `gemini-4-hydrogen` (vào / ra) rồi điền vào bảng dưới. Không lấy giá từ nguồn khác.

| Việc | Token vào | Token ra | Chi phí mỗi lượt |
|---|---|---|---|
| Đọc ảnh chat | 4.605 | 787 | _điền_ |
| Câu hỏi chuyển tiền | 954 | 388 | _điền_ |
| Lời văn đơn tố giác | 434 | 909 | _điền_ |

## Không được nói trên slide

- "Độ chính xác 100%".
- Dự đoán bước tiếp theo "đúng X%" theo nghĩa kẻ gian làm đúng như đoán.
- "Che mọi số trước khi gửi AI": OCR có thể sót.
- "Phụ thuộc dịch vụ trung gian" và "một phần ảnh vượt 30 giây": cả hai đã hết từ 02/12, bỏ khỏi slide Giới hạn đã biết.

## Phải có trên slide Giới hạn đã biết

- OCR có thể sót số viết tay, ảnh mờ hoặc nghiêng. Khi đó ảnh vẫn gửi đi với số không được che.
- Lời văn đơn tố giác do model viết có thể chứa chi tiết không có trong hội thoại gốc. Lượt đo 02/12 có 2 chi tiết như vậy trong 7 đơn, nên người dùng phải đọc lại trước khi nộp.
- Bộ đo phần lớn tự dựng, nhãn chưa có người thứ hai đọc lại. Ảnh thật chỉ có 22 (15 lừa đảo, 7 bình thường).
- Dự đoán bước, chống chèn lệnh và ảnh thật chưa đo lại với model chính thức (số trên là của 01/12).
