# Đo trên link nộp bài, ngày 30/11/2026

Đo https://vi-an-tam.kienhuy-dev.name.vn (bản 21751b2, model `ag/gemini-3.8-flash-low`) bằng `python ai/bench/evaluate.py --url <link>`. Không lượt nào lỗi gọi, không lượt nào dùng model dự phòng. Thời gian là thời gian giám khảo thấy, tính cả mạng.

## Đọc ảnh chat (checkpoint 1, 67 ảnh)

| Chỉ số | Kết quả |
|---|---|
| Đúng lừa đảo hay bình thường | 66/67 (99%) |
| Bắt được lừa đảo | 27/27 |
| Báo nhầm tin thường / tin thường dễ nhầm | 0/8 / 1/32 |
| Đúng kịch bản / đúng bước | 17/17 / 16/17 |
| Ngoài thư viện: vẫn phát hiện / không gán nhầm kịch bản | 10/10 / 7/10 |
| Đúng mức rủi ro | 63/67 (94%) |
| Giây p50 / p95 / max | 7,7 / 14,4 / 23,4 |

## Dự đoán bước tiếp theo (56 điểm cắt từ 14 hội thoại)

Đúng 52/56 (93%): đầu tư, công an, trúng thưởng, việc nhẹ 8/8; hoàn tiền, mượn tiền 7/8; tình cảm 6/8. Giây p50 / p95: 10,6 / 15,4. Con số này đo việc nhận đúng kịch bản và bước, không đo kẻ gian có làm đúng như đoán.

## Câu hỏi lúc chuyển tiền (checkpoint 2, 30 tình huống)

| Chỉ số | Kết quả |
|---|---|
| Phát hiện giao dịch lừa | 18/18 |
| Cảnh báo oan giao dịch thường | 1/12 (tf-26 viện phí) |
| Giao dịch thường bị luật cứng của server hỏi | 12/12 |
| Số câu hỏi trung bình | 1,5 |
| Giây mỗi lượt p50 / p95 / max | 3,9 / 5,8 / 11,8 |

Lần chạy đầu báo oan 12/12 vì script cho mọi tình huống chuyển tới `0000 1111 2222`, số đã nằm trong hồ sơ mẫu, nên server ép lên "check". Script nay dùng số tài khoản ngẫu nhiên cho mỗi tình huống; bảng trên là lần chạy lại.

## Cách đọc số

- Cả 67 ảnh và 30 tình huống đều tự dựng, chưa có mẫu thật. Prompt được chỉnh trên chính bộ này, nên số thật sẽ thấp hơn.
- Một người dán nhãn, chưa có người thứ hai duyệt.

# So sánh model, đo ngày 27/11/2026

## Đề xuất

Dùng `ag/gemini-3.8-flash-low` (qua trammay) cho **cả 4 việc**. Chưa model Bedrock nào đủ tốt để thay.

Rủi ro: trammay đã lỗi 2 lần trong ngày đo (521, 522) và quá giờ nhiều lượt. Cần một đường dự phòng trước khi nộp.

## Đọc ảnh chat (checkpoint 1, 25 ảnh)

| Model | Đúng lừa/thường | Kịch bản | Bước | Câu trích bịa | JSON đúng ngay | Giây TV / max | Token/lượt |
|---|---|---|---|---|---|---|---|
| gemini flash-low | 24/24 | 24/24 | 10/11 | 0/37 | 24/25 | 11,0 / 21,4 | 7466 |
| gemini flash | 25/25 | 25/25 | 11/12 | 0/39 | 25/25 | 15,0 / 35,5 | 8004 |
| Nova Pro | 22/25 | 24/25 | 7/12 | 32/40 | 25/25 | 9,2 / 13,6 | 9007 |
| Nova 2 Lite | 19/25 | 24/25 | 4/12 | 25/54 | 25/25 | 7,1 / 10,9 | 4781 |
| Nova Lite | - | - | - | - | 0/25 | 9,0 / 48,8 | 9619 |

## Tổng hợp hồ sơ (checkpoint 1, 12 hồ sơ)

| Model | Kịch bản | Bước | Câu trích bịa | JSON đúng ngay | Giây TV / max | Token/lượt |
|---|---|---|---|---|---|---|
| gemini flash-low | 12/12 | 10/12 | 0/21 | 12/12 | 9,8 / 22,5 | 7564 |
| gemini flash | 12/12 | 11/12 | 0/21 | 12/12 | 19,5 / 26,5 | 8471 |
| Nova Pro | 10/12 | 8/12 | 16/23 | 12/12 | 9,7 / 19,7 | 8312 |
| Nova 2 Lite | 11/12 | 6/12 | 16/23 | 12/12 | 6,4 / 10,3 | 4823 |
| Nova Lite | - | - | - | 0/12 | 9,0 / 47,9 | 8964 |

## Câu hỏi lúc chuyển tiền (checkpoint 2, 30 tình huống)

| Model | Kết luận đúng | JSON đúng ngay | Giây TV / max mỗi lượt | Token/lượt |
|---|---|---|---|---|
| gemini flash-low | 30/30 | 30/30 | 4,9 / 18,2 | 3114 |
| gemini flash | 28/29 (1 lỗi) | 29/30 | 10,5 / 37,5 | 3665 |
| Nova 2 Lite | 20/30 | 30/30 | 2,1 / 4,5 | 1135 |
| Nova Pro | 20/30 | 30/30 | 2,4 / 9,7 | 1522 |
| Nova Lite | 18/30 | 30/30 | 2,3 / 8,7 | 1603 |

## Lời văn đơn tố giác (checkpoint 3, 6 đơn)

| Model | JSON đúng | Giây TV / max | Token/lượt |
|---|---|---|---|
| gemini flash-low | 6/6 | 6,4 / 8,2 | 2713 |
| gemini flash | 6/6 | 15,4 / 17,0 | 3689 |
| Nova Pro | 6/6 | 4,9 / 6,0 | 1022 |
| Nova 2 Lite | 6/6 | 3,1 / 3,7 | 655 |
| Nova Lite | 4/6 | 3,2 / 3,9 | 789 |

Chưa chấm độ hay và đúng của văn. Phép đếm "số, link bịa" bị báo nhầm (ví dụ "300k" viết thành "300.000") nên không đưa vào bảng.

## Claude trên Bedrock

Không đo được. Sonnet 5.5 (`global.`) và Haiku 5.5 (`us.`) đều trả 403 "is not available for this account". Nova Premier đã ngừng (404).

## Chi phí và cách đọc số

- Bedrock: khoảng 0,70$ trên trần 2$. Tính từ token và giá **ước lượng**, cần đối chiếu hóa đơn AWS.
- Giá trammay chưa biết.
- Toàn bộ mẫu là tự dựng, do AI soạn. Ảnh dựng sạch hơn ảnh chụp thật.
- Prompt được viết và chỉnh trên Gemini, nên Nova có phần thiệt.
- Tổng hợp hồ sơ: dựng bằng nửa đầu hội thoại làm tóm tắt, nửa sau làm ảnh mới.
- Gemini flash: phần đọc ảnh và hồ sơ đo ở đợt đầu, chuyển tiền và đơn tố giác đo lại sau khi trammay hồi phục.

Chạy lại: `python ai/bench/compare.py <model>`. Kết quả từng mẫu nằm trong `ai/bench/results/` (không commit).
