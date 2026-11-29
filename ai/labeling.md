# Hướng dẫn gắn nhãn bộ test

Gửi Nguyễn Huy. Mỗi mẫu là một file (ảnh `.png/.jpg` hoặc `.txt`) và một dòng trong `labels.csv` (UTF-8).

## Cột của `labels.csv`

| Cột | Giá trị | Cách chọn |
|---|---|---|
| `file` | `lua-001.png`, `thuong-001.png` | Không đặt tên người vào tên file |
| `nhan` | `lua`, `binh_thuong` | |
| `kich_ban` | `gia-danh-cong-an`, `viec-nhe-luong-cao`, `hoan-tien-don-hang-ao`, `trung-thuong`, `muon-tien-nguoi-quen`, `tinh-cam-qua-mang`, `dau-tu-sinh-loi`, `tong-tien-hinh-anh-nhay-cam`, `bat-coc-online`, `dat-hang-nho-ung-tien`, `khac`, để trống | Trống khi `binh_thuong`. Lừa đảo ngoài 10 loại thì ghi `khac` |
| `buoc` | 1–5 hoặc trống | Bước **xa nhất** xuất hiện trong mẫu, theo `steps` trong `ai/scenarios/<kich_ban>.json`. Không chắc thì để trống |
| `rui_ro` | `safe`, `check`, `danger` | `danger`: đã đòi tiền, OTP, cài app, hoặc đe dọa. `check`: có dấu hiệu đáng ngờ nhưng chưa đòi gì. `safe`: tin bình thường |
| `loai_nguon` | `that`, `tu_dung` | Slide phải ghi tỷ lệ hai loại |
| `nguon` | link bài công khai, hoặc "người quen đồng ý, ngày …" | Không ghi tên người cho mẫu |
| `da_che` | `ten`, `avatar`, `sdt`, `stk`, `khac`, `khong_can` (nhiều thì cách bằng `;`) | |
| `nguoi_gan` | tên người gắn nhãn | |

Ví dụ:

```
file,nhan,kich_ban,buoc,rui_ro,loai_nguon,nguon,da_che,nguoi_gan
lua-001.png,lua,gia-danh-cong-an,5,danger,that,https://...,ten;sdt;stk,Huy
thuong-001.png,binh_thuong,,,safe,tu_dung,đội tự dựng,khong_can,Huy
```

## Quy tắc

- Chỉ dùng tin đã công khai, hoặc người nhận đồng ý cho dùng.
- Che tên, ảnh đại diện, số điện thoại, số tài khoản của nạn nhân và người thứ ba **trước khi** đưa vào repo hoặc gửi cho AI. Che bằng ô đặc, không làm mờ.
- Cần cả mẫu bình thường dễ nhầm (người thân nhờ chuyển tiền, shipper gọi thu hộ, ngân hàng báo giao dịch) để đo báo nhầm. Mục tiêu khoảng một phần ba số mẫu.
- Phân vân thì ghi vào cuối file `ghi-chu.md`, Wuang quyết.

## Nhãn bước từng tin (`full/`)

Hội thoại đầy đủ từ bước 1 đến bước cuối nằm trong `full/<tên>.txt` (cùng định dạng với `text/`), nhãn trong `full/steps.json`.

- `buoc` là một mảng, **mỗi tin `other:` hoặc `me:` một số**, theo đúng thứ tự trong file. Dòng `system:` và `date:` không dùng ở đây.
- Tin của kẻ lừa đảo: bước mà tin đó thực hiện, theo `steps` của kịch bản. Tin của người dùng: cùng bước với tin nó đang trả lời.
- Bước chỉ tăng, không lùi. Kẻ lừa đảo nhắc lại chiêu cũ sau khi đã sang bước mới thì vẫn ghi bước mới.
- Tin mở đầu chuyển sang bước mới (ví dụ lần đầu đòi tiền) ghi bước mới.
- Đo: `evaluate.py dudoan` cắt hội thoại ở tin cuối của bước k, tính đúng khi nhận đúng kịch bản và bước k.

