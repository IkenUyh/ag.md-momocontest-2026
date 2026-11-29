# ag.md: chấm điểm 28/11 và đường lên 27/30

Chấm theo commit `e3af0b0` (28/11 15:05) và lượt dùng thử link thật lúc 15:22. Thang do mentor tự đặt, không phải rubric chính thức. Sơ loại chỉ chấm A4, link, slide, video, nên mọi việc phải lộ ra ở bốn chỗ đó.

Hiện tại khoảng 22/30, mục tiêu 27. Lên 28 phải nhờ thuyết trình và Q&A ở chung kết.

## Bảng điểm

| Mục con | Hiện tại / tối đa | Mục tiêu | Còn thiếu |
|---|---|---|---|
| Khác biệt với MoMo | 2/3 | 3 | Slide so MoMo, đối thủ, ag.md |
| Dự đoán rồi thành sự thật | 3/4 | 4 | Sửa lệch bước hồ sơ mẫu, số X/12, đặt ở 30 giây đầu video |
| CP2 hỏi theo kịch bản | 1,5/2 | 1,5 | Quay rõ trong video |
| Trùng số tài khoản | 1/1 | 0,5 | Nhắc một dòng, không pitch như đồ thị |
| Sáng tạo | 7,5 | 9 | |
| Số đo AI | 3/4 | 3,5 | Baseline luật cứng, mẫu người viết, ảnh chụp thật, đọc lại nhãn |
| Chạy ổn định | 2,75/3 | 3 | Log uptime, p50/p95, thử 4G |
| Quyền riêng tư | 1,5/2 | 2 | Che STK, SĐT, CCCD trước khi gửi LLM |
| Bài nộp | 1/1 | 1 | A4 có tài khoản dùng thử |
| Chất lượng | 8,25 | 9,5 | |
| Người dùng và vấn đề | 1,5/3 | 2,5 | Chốt một nhóm, số liệu thiệt hại có nguồn |
| Tái hiện vụ lừa có thật | 0/3 | 2,5 | 10–15 vụ báo chí đăng |
| Tích hợp và chi phí | 3/4 | 3,5 | Hình chỗ đặt CP1–3, độ trễ, chi phí/lượt |
| Tác động | 6 | 8,5 | |

Đã có: bộ test 62 mẫu bắt 24/24, báo nhầm 1/38, ngoài thư viện 8/8; chuyển tiền 18/18, oan 0/12. Trên link thật CP2 mất 6,5 giây, tin shipper thật mất 5,8 giây và ra An toàn.

## Lỗi trên link thật

- Hồ sơ mẫu công an trong `seed.py` lệch bước với thư viện. Tin cài app gắn bước 3, đúng ra là bước 4, nên màn hình báo bước 3/5 mà dự đoán lại là bước 5. Sửa `step_index` tin đó và `police_step` thành bước 4, đổi tên bước 2 cho khớp. Soát cả hồ sơ đầu tư.
- Tin của người dùng hiện nhãn "Chưa xếp được bước".
- Hồ sơ An toàn có mục "Tự kiểm chứng" trống.

## Việc cần làm

Khóa code 01/12, đo và quay 02/12, nộp 03/12.

P0, trước 01/12:
1. Nguyễn Huy sửa lệch bước hồ sơ mẫu ngay hôm nay.
2. Wuang và Nguyễn Huy đếm dự đoán được xác nhận trên 12 hồ sơ, ghi cả ca sai.
3. Wuang thêm khoảng 15 mẫu nhập vai trên Zalo thật, chụp lại 10 ảnh bằng camera, chạy baseline luật cứng, nhờ người khác đọc lại 42 nhãn mới.
4. Nguyễn Huy che STK, SĐT, CCCD, email trước khi gọi LLM, chạy lại bench.
5. Kiến Huy ping hai link 5 phút một lần tới 11/12, đo p50/p95, thử 4G, sửa hai lỗi giao diện.

P1, 29/11–02/12:
6. Huy tái hiện 10–15 vụ lừa có thật trên báo hoặc trang công an. Dựng lại đoạn chat, cho hệ thống đọc lần lượt, ghi bước báo Nguy hiểm, dự đoán có đúng không, nạn nhân mất tiền ở bước nào và bao nhiêu. Kết quả là bảng kiểu "13/15 vụ được cảnh báo trước lần chuyển tiền đầu", có link nguồn. Các vụ này nhập luôn vào bộ test.
7. Kiến Huy đo số lần bấm tới kết luận, cỡ chữ nhỏ nhất, độ tương phản màn kết luận.
8. Huy chốt đối tượng (gợi ý: người lớn tuổi có con cùng dùng MoMo), tìm 2–3 số liệu thiệt hại có nguồn.
9. Cả nhóm làm slide tích hợp: CP1 trong app, CP2 trước nút xác nhận chuyển, CP3 nối đội vận hành.

Bài nộp 02/12:
- Video mở bằng cảnh dự đoán thành sự thật trong 30 giây đầu.
- Slide 10 trang: vấn đề, khoảng trống MoMo, sản phẩm, killer feature, đánh giá, tái hiện vụ thật, kỹ thuật và quyền riêng tư, tích hợp và chi phí, giới hạn, đội.
- Trang giới hạn: dữ liệu tự dựng, phụ thuộc trammay, 7 kịch bản, chưa thử với người dùng ngoài nhóm.
- A4: hai link, tài khoản dùng thử, đường bấm 2 phút.

Không làm: kịch bản thứ 8, đồ thị tài khoản, extension, giọng nói, nhiều agent, chỉnh giao diện cho đẹp, sửa prompt cho đẹp số.

## Câu hỏi giám khảo

- Báo nhầm bao nhiêu, trên dữ liệu nào, ai gán nhãn?
- Kịch bản ngoài thư viện thì sao? (8/8 phát hiện, 7/8 không gán nhầm.)
- LLM mất 6–26 giây, MoMo chấm giao dịch trong 100–300 ms. Đặt vào luồng thật thế nào?
- Dữ liệu chat đi đâu, trammay là gì, lưu bao lâu, sập thì sao?
- Khác gì cảnh báo tài khoản nhận MoMo đang có?
- Đã có người dùng thật thử chưa? Trả lời là chưa, rồi đưa bảng tái hiện vụ thật.
