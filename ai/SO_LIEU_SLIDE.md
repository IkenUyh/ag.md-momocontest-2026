# Số liệu AI gửi người làm slide (bản nháp 01/12)

**Số chính thức chạy ngày 02/12 qua link deploy.** Bản này để dựng khung slide, chưa phải số cuối.

## Hệ thống

- Model: `ag/gemini-4-hydrogen-low` (đa phương thức), không tự train. Trước 01/12 dùng `ag/gemini-3.8-flash-low`, đã ngừng phục vụ.
- Đội tự xây: thư viện kịch bản lừa đảo Việt Nam theo từng bước, luật cứng, cách ghép các bước, bộ test và bộ đo.
- Bước tiếp theo lấy từ thư viện kịch bản, **không do model viết**.

## Độ chính xác (đo trên máy 01/12, sau khi che số trong ảnh, `bench/KET_QUA.md`)

| Chỉ số | Kết quả |
|---|---|
| Ảnh chat: đúng lừa hay thường | 66/66 (1 mẫu lỗi gọi) |
| Bắt được lừa đảo / báo nhầm tin thường | 27/27, 0/39 |
| Đúng kịch bản / đúng bước | 17/17, 16/17 |
| Chiêu ngoài thư viện, vẫn phát hiện | 10/10 |
| Chuyển tiền: phát hiện / báo oan | 17/17, 3/10 (3 mẫu lỗi quá giờ) |
| Thời gian mỗi ảnh P50 / P95 | 10,6s / 29,1s |
| Thời gian mỗi lượt chuyển tiền P50 / P95 | 5,3s / 26,1s |

Đo thêm cùng ngày, **trước** khi che số trong ảnh (`testset/README.md`): dự đoán bước 50/56, chống chèn lệnh 12/12, ảnh lừa đảo thật 14/15, báo động giả 0/7.

Phải ghi kèm trên slide: phần lớn mẫu tự dựng (AI soạn), nhãn chưa được người khác đọc lại; ảnh thật chỉ có 16 và chỉ chấm lừa hay không; prompt chuyển tiền từng được chỉnh theo chính bộ tình huống.

## Token và chi phí

Token đo ngày 29/11 bằng model cũ, **phải đo lại** với model mới trước khi đưa lên slide:

| Việc | Vào | Ra |
|---|---|---|
| Đọc ảnh chat | 7.282 | 1.016 |
| Tổng hợp hồ sơ | 7.334 | 954 |
| Câu hỏi chuyển tiền (lượt đầu) | 3.181 | 114 |
| Lời văn đơn tố giác | 2.461 | 327 |

Chi phí một lượt = (token vào × giá vào + token ra × giá ra) / 1.000.000. Chưa điền được tiền vì chưa có giá niêm yết của model.

## Không được nói trên slide

- "Độ chính xác 100%".
- Dự đoán bước tiếp theo "đúng X%" theo nghĩa kẻ gian làm đúng như đoán.
- "Che mọi số trước khi gửi AI": OCR có thể sót.
