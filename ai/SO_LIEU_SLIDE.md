# Số liệu AI gửi người làm slide (bản nháp 29/11)

**Số chính thức chạy ngày 02/12 qua link deploy.** Bản này để dựng khung slide, chưa phải số cuối.

## Hệ thống

- Model: `gemini-3.8-flash-low` (đa phương thức), không tự train.
- Đội tự xây: thư viện 7 kịch bản lừa đảo Việt Nam theo 5 bước, luật cứng, cách ghép các bước, bộ test và bộ đo.
- Bước tiếp theo lấy từ thư viện kịch bản, **không do model viết**. Lúc chuyển tiền hệ thống nhắc lại dự đoán đã báo.

## Độ chính xác (đo 28/11, trên máy, 62 ảnh dựng và 30 tình huống)

| Chỉ số | Kết quả |
|---|---|
| Bắt được lừa đảo | 24/24 |
| Báo nhầm tin bình thường | 1/38 |
| Đúng kịch bản (mẫu thuộc thư viện) | 16/16 |
| Đúng bước | 15/16 |
| Chiêu ngoài thư viện, vẫn phát hiện | 8/8 |
| Chuyển tiền: phát hiện giao dịch lừa / cảnh báo oan | 18/18, 0/12 |

Phải ghi kèm trên slide: **toàn bộ mẫu tự dựng (AI soạn), chưa đo trên tin thật**; prompt chuyển tiền từng được chỉnh theo chính bộ 30 tình huống.

## Vì sao chọn model này (đo 27/11, `bench/KET_QUA.md`)

- Đọc ảnh: 0/37 câu trích bịa. Nova Pro 32/40 vì đọc sai tiếng Việt.
- Chuyển tiền: 30/30, các bản Nova 18–20/30.

## Thời gian chờ qua link thật (thử 29/11, rất ít mẫu)

- Phân tích ảnh: p50 11,1s, p95 15,0s (3 ảnh).
- Mỗi lượt chuyển tiền: p50 4,6s, p95 16,7s (6 lượt).

## Token mỗi lượt gọi model (đo 29/11, trên máy)

| Việc | Vào | Ra | Tổng | Số lượt đo |
|---|---|---|---|---|
| Đọc ảnh chat | 7.282 | 1.016 | 8.298 | 3 |
| Tổng hợp hồ sơ (ảnh mới + tóm tắt) | 7.334 | 954 | 8.289 | 2 |
| Câu hỏi chuyển tiền (lượt đầu) | 3.181 | 114 | 3.295 | 2 |
| Lời văn đơn tố giác | 2.461 | 327 | 2.788 | 1 |

Chi phí một lượt = (token vào × giá vào + token ra × giá ra) / 1.000.000. **Chưa điền được tiền:** chưa biết giá của dịch vụ đang gọi, và slide nên dùng giá niêm yết chính thức của model. Người điền giá phải ghi nguồn và ngày xem. Token ra có thể chưa gồm phần suy luận của model.

## Không được nói trên slide

- "Độ chính xác 100%".
- Dự đoán bước tiếp theo "đúng X%" theo nghĩa kẻ gian làm đúng như đoán. Con số đo được chỉ là nhận đúng kịch bản và bước.
- Đã đo trên tin lừa đảo thật.
