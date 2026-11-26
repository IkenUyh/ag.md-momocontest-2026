# chat-render

Script biến file văn bản đoạn chat thành ảnh PNG trông như ảnh chụp màn hình điện thoại. Wuang và Nguyễn Huy dùng nó để làm mẫu tự dựng (`loai_nguon = tu_dung`) cho bộ test của AI.

Ảnh rộng 390 px nhân hệ số pixel (mặc định 3, tức 1170 px). Đoạn chat dài thì ảnh cao thêm, không bị cắt. Đoạn ngắn vẫn cao tối thiểu bằng một màn hình (844 px nhân hệ số).

## Cài một lần

Cần Node.js 20 trở lên. Từ gốc repo:

```bash
npm run render:setup
```

Lệnh này cài thư viện trong `tools/chat-render/` và tải bản Chromium không giao diện cho Playwright (khoảng 280 MB, lưu ở thư mục cache của Playwright, không nằm trong repo).

## Chạy

Từ gốc repo:

```bash
npm run render -- ai/testset/text ai/testset/images
```

Script đọc mọi file `.txt` trong thư mục đầu (không đọc thư mục con) và ghi ảnh cùng tên vào thư mục sau, ví dụ `lua-001.txt` ra `lua-001.png`. Thiếu thư mục sau thì ảnh ghi cạnh file `.txt`. Có thể đưa một file `.txt` thay cho thư mục. Đường dẫn tính từ chỗ bạn gõ lệnh, nên cũng chạy được trong `tools/chat-render/` với `npm run render -- samples out`.

Tùy chọn thêm sau dấu `--`:

- `--scale 2` hoặc `--scale 3`: hệ số pixel, mặc định 3.
- `--style sms-like`: ép mọi file dùng một kiểu, bỏ qua dòng `style:` trong file.
- `--no-statusbar`: bỏ thanh trạng thái (giờ, sóng, pin) ở mọi ảnh.
- `--html`: ghi thêm file `.html` cạnh ảnh, mở bằng trình duyệt để soi khi ảnh trông sai.

Dòng in ra cho biết tên ảnh, kiểu và kích thước. File có dòng không hiểu được thì script in cảnh báo rồi vẫn dựng ảnh. Lệnh trả mã lỗi 1 nếu có file không dựng được.

## Định dạng file đầu vào

File UTF-8, gồm phần đầu, một dòng `---`, rồi đến đoạn chat:

```
style: zalo-like
contact: Anh Minh
time: 09:14
---
date: 09:10 Hôm nay
other: Chào em, anh bên bộ phận chăm sóc khách hàng
me: Dạ anh cần gì ạ
other 09:12: Đơn hàng của em bị lỗi, bên anh hoàn tiền 489.000đ nhé
other: Em bấm vào http://hoantien-nhanh.example/nhan-tien để nhận
other: [Hình ảnh: phiếu hoàn tiền]
me: [Chuyển khoản: 2.000.000đ | Phí hồ sơ]
```

### Phần đầu

Mọi khóa đều không bắt buộc.

| Khóa | Giá trị | Mặc định |
|---|---|---|
| `style` | `zalo-like`, `messenger-like`, `sms-like` | `zalo-like` |
| `contact` | tên hoặc số hiện ở thanh trên | `Người lạ` |
| `subtitle` | dòng nhỏ dưới tên, ví dụ `Truy cập 5 phút trước` | tùy kiểu |
| `avatar` | 1–2 ký tự trong ảnh đại diện | chữ cái đầu của từ cuối trong `contact`, hoặc hình người nếu `contact` là số |
| `time` | giờ ở thanh trạng thái, dạng `HH:MM` | `09:41` |
| `statusbar` | `off` để bỏ thanh trạng thái | bật |
| `battery` | phần trăm pin, 0 đến 100 | `76` |

### Đoạn chat

Mỗi dòng bắt đầu bằng một trong các tiền tố sau:

- `other:` là tin của người kia (bên trái), `me:` là tin của mình (bên phải).
- `other 09:12:` hay `me 09:15:` là tin kèm giờ. Kiểu `zalo-like` hiện giờ trong bong bóng cuối của mỗi cụm tin liền nhau, `sms-like` hiện ngay dưới cụm, `messenger-like` hiện giờ của tin đầu cụm thành dòng giữa màn hình.
- `date:` là dòng ngày ở giữa đoạn chat, ví dụ `date: Thứ Hai, 23/11/2026` hoặc `date: Hôm qua lúc 20:10`. Ghi nguyên văn chữ bạn muốn hiện.
- `system:` là dòng thông báo ở giữa, ví dụ `system: Bạn đã kết bạn với Anh Minh`.

Dòng không có tiền tố được nối vào tin ngay trước nó thành tin nhiều dòng. Dòng trống bị bỏ qua.

Nội dung tin được xử lý như sau:

- Link tự gạch chân và đổi màu. Script nhận `http://`, `https://`, `www.` và tên miền trần có đuôi quen thuộc (`.vn`, `.com`, `.xyz`, `.top`, `.example` và một số đuôi khác).
- Số tiền như `489.000đ`, `25.000.000 VND`, `500k`, `2tr` không bị ngắt giữa dòng.
- Cả tin chỉ gồm `[Hình ảnh]` hiện thành khung xám ghi "[Hình ảnh]". Viết `[Hình ảnh: mô tả]` thì mô tả hiện nhỏ bên dưới.
- Cả tin chỉ gồm `[Chuyển khoản: số tiền]` hoặc `[Chuyển khoản: số tiền | ghi chú]` hiện thành thẻ chuyển tiền chung chung, không mang tên ngân hàng hay ví nào.

### Ba kiểu giao diện

Ba kiểu chỉ gợi bố cục chung của ứng dụng nhắn tin: bong bóng hai bên, thanh trên có tên liên hệ, ô nhập tin ở dưới. Icon vẽ bằng nét đơn giản, màu chọn trung tính. Không có logo, icon hay tên thương hiệu thật nào trong ảnh. Tên kiểu chỉ để người làm bộ test dễ nhớ.

- `zalo-like`: thanh trên màu xanh, nền xám xanh, ảnh đại diện ở tin đầu cụm, giờ nằm trong bong bóng.
- `messenger-like`: thanh trên trắng, bong bóng bo tròn, tin của mình nền tím chữ trắng, ảnh đại diện ở tin cuối cụm.
- `sms-like`: thanh trên xám nhạt căn giữa, không có ảnh đại diện trong khung tin, tin của mình nền xanh lá.

Chữ dùng font Roboto nhúng sẵn (gói `@fontsource/roboto`, phần latin, latin-ext và vietnamese), nên ảnh hiện đủ dấu tiếng Việt và giống nhau trên Linux, Windows lẫn macOS.

## Ghép với hướng dẫn gắn nhãn

Theo `ai/labeling.md` ở nhánh `ai/huong-dan-nhan-transfer-check`:

- Đặt tên file `.txt` theo tên mẫu, ví dụ `lua-001.txt`, `thuong-001.txt`. Ảnh ra giữ nguyên tên nên cột `file` trong `labels.csv` ghi `lua-001.png`.
- Mẫu dựng bằng script này ghi `loai_nguon = tu_dung`.
- Không ghi tên, số điện thoại hay số tài khoản thật vào `contact`, `avatar` và nội dung tin. Dùng tên chung chung và số rõ ràng là giả, như `0123 456 789`. Link giả nên dùng đuôi `.example`.
- `labels.csv` và `ghi-chu.md` nằm chung thư mục cũng không sao, script chỉ đọc file `.txt`.

## File mẫu

`samples/` có 3 file, mỗi kiểu một file, ảnh kết quả ở `samples/output/`:

- `hoan-tien-zalo.txt`: kịch bản hoàn tiền đơn hàng ảo, dài hơn một màn hình, có link, tin ảnh, tin nhiều dòng.
- `viec-nhe-messenger.txt`: kịch bản việc nhẹ lương cao, có dòng ngày, tin ảnh và thẻ chuyển tiền.
- `trung-thuong-sms.txt`: tin nhắn trúng thưởng dạng không dấu, có tên miền trần và giờ dưới cụm tin.

Dựng lại ảnh mẫu bằng `npm run samples` trong `tools/chat-render/`.

## Kiểm thử

```bash
cd tools/chat-render && npm test
```

Test bao phần đọc file và phần tô link, số tiền. Phần giao diện kiểm bằng mắt trên ảnh mẫu.

## Thư viện

- [Playwright](https://playwright.dev) (Apache-2.0): mở Chromium không giao diện và chụp ảnh.
- [@fontsource/roboto](https://fontsource.org/fonts/roboto) (SIL Open Font License 1.1): font Roboto nhúng vào ảnh.
