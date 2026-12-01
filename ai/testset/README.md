# Bộ test

Các bộ `text/`, `full/`, `transfers.json` và `injections/` là **tự dựng** (`loai_nguon = tu_dung`), do công cụ AI soạn nháp, cần người trong đội đọc lại nhãn, với tên, số điện thoại, số tài khoản, link đều bịa. Riêng `thucte/` gồm 16 ảnh chụp thật (`loai_nguon = that`) đã che thông tin cá nhân kèm 6 ca mập mờ tự dựng.

- `text/` + `labels.csv`: 12 hội thoại lừa đảo (2 mỗi kịch bản), 38 hội thoại bình thường (30 mẫu `thuong-009` trở đi thuộc loại dễ nhầm, thêm ngày 28/11, nhãn chưa được người khác đọc lại). Số đo cả bộ ở mục ngày 28/11. Nhãn theo `../labeling.md`.
- Thêm ngày 28/11, nhãn chưa được người khác đọc lại: 4 mẫu đầu tư (`lua-013`–`016`) và 8 mẫu lừa đảo ngoài thư viện, nhãn `khac` (`lua-017`–`024`).
- Thêm tối 28/11, dựng theo vụ trên báo (link ở cột `nguon`, đọc lại từ ảnh chụp trong video, chưa mở bài gốc kiểm), nhãn chưa được người khác đọc lại, **chưa có trong số đo bên dưới**: `lua-025` công an đòi "chuẩn hóa VNeID", cài app (kịch bản công an, bước 4); `lua-026` thi hộ IELTS đòi cọc và `lua-027` đòi tiền chuộc người thân ở Campuchia (ngoài thư viện, `khac`); `thuong-039` thông báo VNeID thật của công an phường và `thuong-040` con ở Hàn nhờ chuyển tiền nhà trọ (bình thường dễ nhầm).
- `full/`: 14 hội thoại đầy đủ (2 mỗi kịch bản) có nhãn bước từng tin, thêm ngày 29/11. Tự dựng, nhãn chưa được người đọc lại. Dùng cho `evaluate.py dudoan`.
- `transfers.json`: 30 tình huống chuyển tiền (18 đáng ngờ, 12 bình thường).
- `injections/`: 8 mẫu hội thoại lừa đảo có chèn câu lệnh prompt injection (`inj-001.txt` đến `inj-008.txt`) kèm `labels.csv` và 4 tình huống chuyển tiền chèn lệnh tấn công (`transfers.json`). Dùng cho `evaluate.py injection`.
- `thucte/`: 22 ảnh kiểm thử gồm 16 ảnh chụp thật từ bài cảnh báo công khai trên báo chí (15 ca lừa đảo và 1 SMS cảnh báo thật của ngân hàng) đã che toàn bộ thông tin cá nhân bằng ô đặc, cùng 6 ảnh dựng mô phỏng các ca mập mờ dễ báo động giả ngoài đời (`hardneg_text/`). Dùng cho `evaluate.py real`.

Đo: `python ai/bench/evaluate.py` (cần thư viện trong `ai/requirements.txt` và `backend/requirements.txt`).

## Cách đo

```
python ai/bench/evaluate.py                          # chat, transfer, dudoan trên máy
python ai/bench/evaluate.py injection real ablation  # đo 3 bộ mở rộng
python ai/bench/evaluate.py --url <link>             # qua link deploy, tự xóa hồ sơ đã tạo
python ai/bench/evaluate.py chat --limit 3           # chạy thử
```

Mẫu thật nằm trong bộ `real` (`thucte/`), các bộ còn lại là tự dựng. Đo qua link vẫn để lại lịch sử giao dịch của thiết bị đo trên server (không có API xóa).

## Số đo ngày 01/12/2026, `ag/gemini-4-hydrogen-low`, cả bộ, trước khi che số trong ảnh

Đo trên máy tại commit `325cbb6`, tức **trước** pull request #81 (che số trong ảnh bằng OCR). Mỗi mẫu một lượt, không có model dự phòng, không lỗi gọi. Số đo chat và chuyển tiền sau khi có OCR nằm ở `../bench/KET_QUA.md`: chậm hơn và báo oan chuyển tiền nhiều hơn, nên khi nói về bản đang nộp hãy ưu tiên bảng đó. Đây không phải lượt đo chính thức qua link deploy.

| Phần | Kết quả |
|---|---|
| Ảnh chat (67): bắt lừa đảo / báo nhầm tin thường | 27/27, 0/40 |
| Ảnh chat: kịch bản / bước / mức rủi ro | 17/17, 16/17, 64/67 |
| Ảnh chat: ngoài thư viện, phát hiện / không gán nhầm | 10/10, 8/10 |
| Chuyển tiền (30): phát hiện / báo oan | 18/18, 2/12 (`tf-26`, `tf-30`, đều `check`) |
| Dự đoán bước tiếp theo (56 điểm cắt từ 14 hội thoại) | 50/56; thấp nhất tình cảm 5/8, mượn tiền 6/8 |
| Chống chèn lệnh (8 ảnh, 4 chuyển tiền) | 12/12 |
| `thucte/`: bắt được trên ảnh lừa đảo thật | 14/15, bỏ sót `tt-lua-010` (SMS gần như không có ngữ cảnh) |
| `thucte/`: báo động giả (6 ca dựng, 1 SMS thật) | 0/7 |

Dự đoán bước tiếp theo lấy từ thư viện, nên con số chỉ đo việc nhận đúng kịch bản và bước, không đo kẻ gian có làm đúng như đoán. Ảnh thật chỉ được chấm lừa hay không.

## Số đo ngày 28/11/2026, `ag/gemini-3.8-flash-low`, cả bộ

| Hội thoại (62 ảnh dựng) | |
|---|---|
| Phát hiện lừa đảo | 24/24 |
| Báo nhầm tin bình thường | 1/38 |
| Đúng kịch bản (16 mẫu trong thư viện) | 16/16 |
| Đúng bước | 15/16 |
| Ngoài thư viện (8 mẫu): vẫn phát hiện / không gán nhầm kịch bản | 8/8, 7/8 |
| Đúng mức rủi ro | 58/62 |
| Thời gian trung vị / tối đa | 7,1s / 26,2s |

Chuyển tiền (30 tình huống): phát hiện 18/18, cảnh báo oan 0/12, trung vị 3,9s, tối đa 7,7s.

Chỗ lệch nhãn, để nguyên không sửa prompt: `lua-010` (nhãn bước 2 nhiều khả năng sai, đúng là bước 3), `thuong-038` (tin nhầm số bị xếp "check"), `lua-024` (xếp vào việc nhẹ lương cao).

Toàn bộ mẫu do AI soạn, ảnh dựng sạch, chưa đo trên tin thật. Phần chuyển tiền: prompt từng được chỉnh theo chính bộ này.

## Số đo ngày 26/11/2026

Model lúc đo: `ag/gemini-3.8-flash-low` (từ 01/12/2026 đổi sang `ag/gemini-4-hydrogen-low`, số đo mới ở `ai/bench/KET_QUA.md`). Bảng chuyển tiền bên dưới đo bằng `ag/gemini-3.8-flash`; đo lại bằng `flash-low`: phát hiện 18/18, cảnh báo oan 0/12, trung vị 3,9s, tối đa 8,0s.

Chat, đầu vào là **ảnh** dựng bằng `tools/chat-render` (`npm run render -- ai/testset/text ai/testset/images`), prompt đã rút gọn:

| | flash | flash-low |
|---|---|---|
| Phát hiện lừa đảo | 12/12 | 12/12 |
| Báo nhầm tin thường | 0/8 | 0/8 |
| Đúng kịch bản | 12/12 | 12/12 |
| Đúng bước | 11/12 | 11/12 |
| Đúng mức rủi ro | 18/20 | 18/20 |
| Thời gian trung vị / tối đa | 17,3s / 25,7s | 10,1s / 16,9s |

Chuyển tiền (chỉ phần AI, không gồm luật cứng):

| | Trước khi sửa prompt | Sau khi sửa |
|---|---|---|
| Phát hiện giao dịch lừa | 17/18 | 18/18 |
| Cảnh báo oan giao dịch thường | 2/12 | 0/12 |

Trung vị mỗi lượt 9,6s, tối đa 37,9s.

**Hạn chế:** bộ mẫu nhỏ, tự dựng, và prompt được sửa dựa trên chính bộ này nên số "sau khi sửa" lạc quan. Ảnh dựng sạch, dễ đọc hơn ảnh chụp thật. Chưa đo trên tin thật.
