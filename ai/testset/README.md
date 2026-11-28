# Bộ test

Toàn bộ mẫu ở đây là **tự dựng** (`loai_nguon = tu_dung`), do công cụ AI soạn nháp, cần người trong đội đọc lại nhãn. Tên, số điện thoại, số tài khoản, link đều bịa.

- `text/` + `labels.csv`: 12 hội thoại lừa đảo (2 mỗi kịch bản), 38 hội thoại bình thường (30 mẫu `thuong-009` trở đi thuộc loại dễ nhầm, thêm ngày 28/11, **chưa đo** và nhãn chưa được người khác đọc lại). Các số đo bên dưới chỉ gồm 20 mẫu đầu. Nhãn theo `../labeling.md`.
- Thêm ngày 28/11, **chưa đo**, nhãn chưa được người khác đọc lại: 4 mẫu đầu tư (`lua-013`–`016`) và 8 mẫu lừa đảo ngoài thư viện, nhãn `khac` (`lua-017`–`024`).
- `transfers.json`: 30 tình huống chuyển tiền (18 đáng ngờ, 12 bình thường).

Đo: `python ai/bench/evaluate.py` (cần thư viện trong `ai/requirements.txt` và `backend/requirements.txt`).

## Số đo ngày 26/11/2026

Model đang dùng: `ag/gemini-3.8-flash-low`. Bảng chuyển tiền bên dưới đo bằng `ag/gemini-3.8-flash`; đo lại bằng `flash-low`: phát hiện 18/18, cảnh báo oan 0/12, trung vị 3,9s, tối đa 8,0s.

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
