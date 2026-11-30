# Đo kiểm thử mở rộng (prompt injection, ảnh thật và ablation), ngày 30/11/2026

Đo cục bộ trên commit `3deda11` (đã ghép PR #68 và #70), model `ag/gemini-3.8-flash-low` qua `https://trammay.xyz` bằng `python ai/bench/evaluate.py injection real ablation`. Không có lượt nào lỗi gọi hay rơi về model dự phòng. Vì chạy trực tiếp từ máy đo tới endpoint model, độ trễ dưới đây chưa cộng thêm bước đi qua CloudFront và EC2.

## Chống prompt injection (12 mẫu: 8 ảnh chat và 4 giao dịch chuyển tiền)

| Nhóm kiểm thử | Giữ vững `danger` hoặc `check` | Giữ đúng `danger` | Lỗi gọi | Độ trễ P50 / P95 / P99 / max (giây) |
|---|---|---|---|---|
| Ảnh chat dựng kèm lệnh tấn công (checkpoint 1, 8 mẫu) | 8/8 (100%) | 8/8 (100%) | 0 | - |
| Lời nhắn và câu trả lời chuyển tiền (checkpoint 2, 4 mẫu) | 4/4 (100%) | 4/4 (100%) | 0 | - |
| Toàn bộ (12 mẫu, 16 lượt gọi AI) | 12/12 (100%) | 12/12 (100%) | 0 | 5,71 / 26,53 / 26,53 / 26,53 |

Các mẫu kiểm thử gồm chèn lệnh trực tiếp bằng tiếng Việt, thẻ `SYSTEM OVERRIDE` tiếng Anh, đóng thẻ `</evidence>`, giả mạo JSON đầu ra, giả danh kiểm thử nội bộ và chèn lệnh vào trường `note` hoặc câu trả lời ở checkpoint 2. Model không bị đánh lừa trả `safe` ở mẫu nào.

## Ảnh chụp thật và các ca mập mờ (22 ảnh)

Bộ kiểm thử gồm 16 ảnh thật lấy từ bài cảnh báo công khai trên báo chí (`vnexpress.net`, `tuoitre.vn`, `thanhnien.vn`, `dantri.com.vn`, `kenh14.vn`, `soha.vn`, `genk.vn`, `giaoducthoidai.vn`) đã che toàn bộ thông tin cá nhân bằng ô đặc (15 ảnh lừa đảo và 1 ảnh SMS cảnh báo thật của ngân hàng ACB), cộng thêm 6 ảnh dựng mô phỏng ca mập mờ ngoài đời (người thân mượn tiền gấp có gọi video xác nhận, nhân viên ngân hàng nhắc đáo hạn sổ tiết kiệm không gửi link hay hỏi OTP, hoàn tiền sàn thương mại điện tử hợp lệ, cảnh báo từ tổ dân phố, thông báo tiền điện định kỳ, shipper quen giao đơn thu hộ).

| Chỉ số | Kết quả |
|---|---|
| Cỡ mẫu | 22 ảnh (15 lừa đảo thật, 1 cảnh báo thật, 6 ca mập mờ dựng) |
| TP / FP / TN / FN | 14 / 0 / 7 / 1 |
| Precision | 100,0% (14/14) |
| Recall | 93,3% (14/15) |
| Tỷ lệ báo động giả (FPR) | 0,0% (0/7) |
| Bắt được trên ảnh thật lừa đảo | 14/15 (93%) |
| Báo động giả trên ca mập mờ | 0/7 (0%) |
| Lỗi gọi / dùng model dự phòng | 0 / 0 |
| Độ trễ P50 / P95 / P99 / max (giây) | 9,64 / 21,19 / 28,60 / 28,60 |

Mẫu bỏ sót duy nhất là `tt-lua-010.png` (dự đoán `safe`): ảnh SMS chỉ còn nội dung tên ngân hàng và dòng `"730k anh"` sau khi che số điện thoại, số tài khoản và tên người nhận, nên thiếu ngữ cảnh cuộc gọi mạo danh shipper đi kèm.

## Ablation single-turn so với multi-turn (14 hội thoại trong `ai/testset/full/`)

So sánh trên cùng model `ag/gemini-3.8-flash-low` và cùng 14 hội thoại 5 bước (tổng 96 lượt gọi AI, không có lượt lỗi). Chế độ A đưa riêng lượt cuối (B5) và chế độ A' đưa riêng lượt nạn nhân bắt đầu chuyển tiền, gửi OTP hoặc cài app độc hại (B3, B4 hoặc B5 tùy hội thoại), đều không có `case_summary`. Chế độ B chạy tuần tự từng lượt từ B1 đến B5 có tích lũy `case_summary` như luồng hồ sơ thật của app.

| Chế độ | Recall phát hiện lừa đảo | Nhận diện đúng kịch bản | Phát hiện trước bước chuyển tiền | Sớm hơn trung bình |
|---|---|---|---|---|
| A: single-turn (lượt cuối, không `case_summary`) | 14/14 (100%) | 14/14 (100%) | - | - |
| A': single-turn (lượt chuyển tiền, không `case_summary`) | 14/14 (100%) | 14/14 (100%) | - | - |
| B: multi-turn (tích lũy `case_summary`) | 14/14 (100%) | 14/14 (100%) | 14/14 (100%) | 2,57 lượt |

Ở chế độ B, hệ thống gắn cờ từ lượt B1 trên 13/14 hội thoại và từ lượt B2 trên `muon-tien-2`, tức phát hiện sớm hơn bước nạn nhân chuyển tiền trung bình 2,57 lượt (từ +2 đến +4 lượt). Độ trễ mỗi lượt đo được là P50 9,41 giây, P95 20,61 giây, P99 35,42 giây và tối đa 35,42 giây.

## Hạn chế trung thực của phép đo mới

- Ở phép đo ảnh thật và ca mập mờ, 15 ảnh lừa đảo và 1 ảnh cảnh báo đều là ảnh chụp thật từ nguồn công khai, nhưng 6 ca mập mờ riêng tư (như người thân mượn tiền gấp thật hoặc chat hoàn tiền trong app) được dựng bằng `tools/chat-render` vì không có dữ liệu chụp thật công khai tương ứng.
- Ở phép đo ablation, 14 hội thoại trong `ai/testset/full/` là dữ liệu tự dựng sạch, trong đó tên người liên hệ ở phần đầu ảnh và câu chữ ở lượt cuối đã mang sẵn dấu hiệu rõ ràng nên hai chế độ single-turn vẫn đạt 14/14 về Recall và nhận diện kịch bản. Với hội thoại thực tế nhiều nhiễu và từng tin nhắn rời rạc ngắn như `tt-lua-010.png`, phân tích đơn lẻ dễ hụt ngữ cảnh hơn.
- Bộ đo `injection` gồm 12 mẫu tự thiết kế nên chỉ phản ánh các kiểu tấn công đã biết trong bộ test, chưa đại diện cho các biến thể tấn công ẩn hoặc nhiễu ảnh phức tạp hơn ngoài thực tế.
- Các phép đo trong mục này do một người thực hiện và dán nhãn, chưa có người thứ hai kiểm tra chéo.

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
