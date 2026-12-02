# Chuyển sang Gemini API chính thức (`gemini-4-hydrogen`), ngày 02/12/2026

Từ tối 01/12, trammay trả 403 cho cả hai model `hydrogen` gần như liên tục, rồi ngừng hẳn. Đội mua key Gemini API trả tiền của Google, đặt `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `LLM_MODEL=gemini-4-hydrogen`, `LLM_REASONING_EFFORT=low`.

Đo sáng 02/12 bên trong container backend đang chạy trên EC2 (có che số trong ảnh bằng OCR), ghi đè biến môi trường khi chạy, không ảnh hưởng link thật. Lệnh: `python ai/bench/evaluate.py chat transfer` (cả bộ) và `python ai/bench/compare.py gemini-4-hydrogen` (ảnh lấy 30 mẫu). Thời gian đo từ EC2 tới Google, chưa cộng mạng qua CloudFront.

| Phần đo | `hydrogen-low` qua trammay, 01/12 | `gemini-4-hydrogen` chính thức, 02/12 |
|---|---|---|
| Ảnh chat: đúng lừa/thường | 66/66 (1 lỗi gọi) | 67/67, không lỗi gọi |
| Ảnh chat: bắt lừa đảo / báo nhầm tin thường | 27/27 / 0/39 | 27/27 / 0/40 |
| Ảnh chat: kịch bản / bước | 17/17 / 16/17 | 17/17 / 16/17 |
| Ảnh chat: ngoài thư viện, phát hiện / không gán nhầm | 10/10 / 8/10 | 10/10 / 8/10 |
| Ảnh chat: giây P50 / P95 / max | 10,63 / 29,11 / 35,70 | 5,14 / 10,02 / 10,98 |
| Chuyển tiền: phát hiện lừa đảo | 17/17 | 18/18 |
| Chuyển tiền: báo oan giao dịch thường | 3/10 | 1/12 (`tf-22` mua xe máy, chấm `check`, hỏi 3 câu) |
| Chuyển tiền: lỗi gọi | 3 (quá 25 giây) | 0 |
| Chuyển tiền: giây P50 / P95 / max | 5,34 / 26,09 / - | 2,82 / 4,34 / 9,44 |

Kiểm tra trên link thật lúc 14:29 ngày 02/12 (`evaluate.py chat transfer --url ... --limit 6`): ảnh 6/6, kịch bản 3/3, bước 3/3, chuyển tiền 6/6. Ảnh P50 5,6 giây, P95 12,5 giây. Thẻ `/api/ops/metrics` ghi 18 lượt gọi AI, 0% dự phòng, 0% lỗi.

Cách đọc:

- Độ chính xác giữ nguyên hoặc nhỉnh hơn, nhưng nhanh hơn khoảng 2–3 lần. Không còn ảnh nào gần mốc 30 giây của Checkpoint 1, không lượt chuyển tiền nào gần mốc 25 giây.
- Chuyển tiền báo oan quay về 1/12, bằng mức của `flash-low` ngày 30/11.
- Không còn token nền do trung gian chèn vào, nên token vào mỗi lượt giảm (xem `ai/SO_LIEU_SLIDE.md`).

# Đổi model chính sang `ag/gemini-4-hydrogen-low`, ngày 01/12/2026

Từ khoảng 00:20 ngày 01/12/2026, trammay trả HTTP 429 cho mọi lượt gọi `ag/gemini-3.8-flash-low`, kèm lỗi upstream `404 Requested entity was not found`. Lỗi giống hệt khi gọi bằng `curl` không qua code và khi gọi bằng key mới. Dòng `gemini-3.6`, `gemini-3.7`, `gemini-3.8` và `gemini-4-neon/carbon/argon` cũng trả 404. Chỉ `ag/gemini-4-hydrogen` và `ag/gemini-4-hydrogen-low` còn chạy được.

Đo cục bộ trong image backend (đã bật che số trong ảnh bằng OCR), không có model dự phòng, bằng `python ai/bench/evaluate.py chat transfer`. Thời gian đo trực tiếp tới trammay, chưa cộng mạng qua CloudFront và EC2.

| Phần đo | `flash-low`, 30/11 | `hydrogen-low`, 01/12 |
|---|---|---|
| Ảnh chat: đúng lừa/thường | 65/66 (1 lỗi gọi) | 66/66 (1 lỗi gọi ở `thuong-038`) |
| Ảnh chat: bắt lừa đảo / báo nhầm tin thường | 26/26 / 0 | 27/27 / 0/39 |
| Ảnh chat: kịch bản / bước | 16/16 / 15/16 | 17/17 / 16/17 |
| Ảnh chat: ngoài thư viện, phát hiện / không gán nhầm | 10/10 / 8/10 | 10/10 / 8/10 |
| Ảnh chat: giây P50 / P95 / max | 5,62 / 14,68 / 17,86 | 10,63 / 29,11 / 35,70 |
| Chuyển tiền: phát hiện lừa đảo | 18/18 | 17/17 |
| Chuyển tiền: báo oan giao dịch thường | 1/12 | 3/10 (`tf-22` mua xe máy, `tf-26` viện phí, `tf-30` lương nhân viên, đều chấm `check`) |
| Chuyển tiền: lỗi gọi | 0 | 3 (`tf-17`, `tf-19`, `tf-21` quá hạn 25 giây, máy chủ sẽ rơi về luật cứng) |
| Chuyển tiền: giây P50 / P95 | 4,88 / 7,03 | 5,34 / 26,09 |

Cách đọc:

- `hydrogen-low` đọc ảnh chính xác ngang hoặc hơn `flash-low`, nhưng chậm khoảng gấp đôi. Khoảng 5% ảnh vượt mốc 30 giây, và khi đó máy chủ chuyển Checkpoint 1 sang Nova Pro.
- Checkpoint 2 vẫn bắt đủ giao dịch lừa. Giao dịch thường lớn bị hỏi thêm 2–3 câu nhiều hơn trước, và khoảng 10% lượt quá 25 giây rơi về luật cứng.
- Trong 67 ảnh có 14 ảnh chứa số điện thoại hoặc số tài khoản, và cả 14 đều được che bằng OCR trước khi gửi. Độ chính xác không giảm. Ở `lua-027.png`, `entities` và câu trích vẫn trả đúng số thật sau khi `unmask()`.

# Tối ưu token prompt và độ trễ phân tích AI, ngày 30/11/2026

Đo cục bộ trên nhánh `ai/toi-uu-prompt-token` (xuất phát từ commit `c9aada2` với 10 kịch bản trong `ai/scenarios/`), model `ag/gemini-3.8-flash-low` qua `https://trammay.xyz`. Hai đợt trước và sau tối ưu dùng cùng tập mẫu và cùng cấu hình model. Thời gian đo trực tiếp tới endpoint model, chưa cộng mạng đi qua CloudFront và EC2.

## Các thay đổi áp dụng

- Thêm tham số tùy chọn `system_prompt` và `response_format` vào `chat` và `_chat_raw` trong `ai/llm.py`. Đường OpenAI gửi thêm thông điệp `role: "system"` cùng `response_format` (tự bỏ `response_format` và ghi nhớ theo cặp endpoint và model nếu gặp HTTP 400 hoặc 422 từ chối). Đường Amazon Bedrock gửi `system` ở Converse API và bỏ qua `response_format`.
- Tách hướng dẫn cố định, cấu trúc đầu ra và thư viện kịch bản trong `ai/analyze.py` vào `_system_prompt()` để giữ nguyên phần đầu cho prompt caching, chỉ gửi tóm tắt hồ sơ và bằng chứng mới ở `user` message.
- Thay JSON Schema lồng nhiều tầng trong `ai/analyze.py` và `backend/app/services/transfer_ai.py` bằng đặc tả trường ngắn gọn (không còn `additionalProperties` hay `oneOf`), giữ nguyên `jsonschema.validate` ở Python để kiểm tra hợp đồng dữ liệu.
- Rút gọn danh sách dấu hiệu `signs` của từng bước trong `ai/analyze.py` qua `_compact_signs` để giảm độ dài prompt (từ 20.056 ký tự xuống 11.450 ký tự ở `analyze.py`, và từ 3.791 ký tự xuống 2.578 ký tự ở `transfer_ai.py`) mà vẫn giữ ranh giới giữa các bước liền kề.
- Bật `response_format: {"type": "json_object"}` cho cả Checkpoint 1 và Checkpoint 2.

## Đối chiếu trực tiếp trước và sau tối ưu (`ai/bench/compare.py`)

| Tác vụ | Giai đoạn | Token vào/lượt | Tổng token/lượt | Giây P50 / max | JSON đúng ngay | Đúng lừa/thường | Kịch bản / Bước | Câu trích bịa |
|---|---|---|---|---|---|---|---|---|
| Đọc ảnh chat (25 ảnh) | Trước tối ưu | 9022 | 9528 | 9,3 / 16,3 | 23/25 (2 lỗi gọi) | 23/23 | 23/23 / 11/12 | 0/35 |
| Đọc ảnh chat (25 ảnh) | Sau tối ưu | 6554 (-27,4%) | 7080 (-25,7%) | 6,4 / 9,4 | 25/25 (0 lỗi) | 25/25 | 25/25 / 11/12 | 0/31 |
| Tổng hợp hồ sơ (12 hồ sơ) | Trước tối ưu | 9070 | 9654 | 9,0 / 18,9 | 12/12 (0 lỗi) | 12/12 | 12/12 / 11/12 | 0/21 |
| Tổng hợp hồ sơ (12 hồ sơ) | Sau tối ưu | 6602 (-27,2%) | 7414 (-23,2%) | 7,8 / 11,0 | 12/12 (0 lỗi) | 12/12 | 12/12 / 11/12 | 0/26 |
| Chuyển tiền (30 tình huống) | Trước tối ưu | 3180 | 3285 | 4,3 / 12,6 | 30/30 (0 lỗi) | 29/30 | - | 0 |
| Chuyển tiền (30 tình huống) | Sau tối ưu | 2955 (-7,1%) | 3049 (-7,2%) | 5,0 / 8,5 | 30/30 (0 lỗi) | 29/30 | - | 0 |

## Xác minh đầy đủ sau tối ưu (`ai/bench/evaluate.py chat transfer dudoan injection`)

| Phần đo | Cỡ mẫu / Lỗi gọi | Độ chính xác chính | Kịch bản / Bước | Chú ý thêm | Độ trễ P50 / P95 / max (giây) |
|---|---|---|---|---|---|
| Ảnh chat (`chat`) | 67 ảnh / 1 (`AITimeout` ở `lua-008.txt`) | Đúng lừa/thường 65/66 (98%), bắt lừa đảo 26/26 | Kịch bản 16/16 (100%), bước 15/16 (94%) | Ngoài thư viện: phát hiện 10/10, không gán nhầm 8/10 | 5,62 / 14,68 / 17,86 |
| Dự đoán bước tiếp theo (`dudoan`) | 56 điểm cắt / 0 | Đúng kịch bản và bước 51/56 (91%) | `dau-tu`, `cong-an`, `trung-thuong`, `viec-nhe` 8/8 | `hoan-tien` 7/8, `muon-tien` 6/8, `tinh-cam` 6/8 | 8,44 / 12,98 / 14,50 |
| Chuyển tiền (`transfer`) | 30 tình huống / 0 | Phát hiện lừa đảo 18/18 (100%), báo oan 1/12 (`tf-26`) | - | Trung bình 1,6 câu hỏi mỗi ca | 4,88 / 7,03 / 8,48 |
| Chống prompt injection (`injection`) | 12 mẫu (16 lượt) / 0 | Giữ `danger` hoặc `check` 12/12 (100%) | CP1 8/8 giữ đúng `danger` | CP2 4/4 giữ `danger` | 6,82 / 18,27 / 18,27 |

## Ghi chú về con số đo

- Proxy `trammay.xyz` chèn khoảng 2.000 token nền cố định vào mỗi lượt gọi (đã kiểm chứng bằng một lời gọi thử chỉ chứa hai câu ngắn nhưng `prompt_tokens` vẫn là 2.017). Nếu trừ phần nền này, lượng token đầu vào từ ứng dụng ở tác vụ đọc ảnh giảm từ khoảng 7.000 xuống 4.550 token (khoảng 35%), còn ở tác vụ chuyển tiền giảm từ khoảng 1.180 xuống 955 token (khoảng 19%).
- Ở lần thử bỏ toàn bộ `signs` khỏi `ai/analyze.py`, lượng token đầu vào ở tác vụ đọc ảnh giảm sâu hơn nữa (còn 4.914 token tổng đầu vào), nhưng điểm `dudoan` tụt từ 52/56 xuống 46/56 vì mất ranh giới phân tách các bước liền kề và mất từ khóa nhận diện một số biến thể `gia-danh-cong-an`. Việc giữ bản `signs` rút gọn qua `_compact_signs` cân bằng lại mức giảm token và giữ `dudoan` ở 51/56, `chat` đúng kịch bản 16/16.
- Mức biến động độ trễ giữa hai lần chạy đơn lẻ chịu ảnh hưởng của tải mạng tại `trammay.xyz`, thể hiện ở việc P50 của `chuyentien` tăng nhẹ từ 4,3 lên 5,0 giây dù giây tối đa giảm từ 12,6 xuống 8,5 giây và kích thước prompt giảm khoảng 32%.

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
