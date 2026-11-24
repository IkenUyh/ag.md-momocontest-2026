# 10. Hoàn thiện và deploy bản cuối

Hạn: 23:59 ngày 01/12, cũng là lúc khóa code. Đọc `prompts/CONTEXT.md` trước.

## Việc cần làm

1. Đi lại toàn bộ luồng trên link thật, ghi danh sách lỗi theo mức: chặn demo, xấu, nhỏ. Sửa hết loại chặn demo trước.
2. Rà giao diện:
   - Mọi chỗ gọi API có trạng thái đang tải, lỗi và trống.
   - Không còn chữ "Đang làm", chữ tiếng Anh sót lại hay dữ liệu thử vô nghĩa.
   - Số tiền, ngày giờ định dạng kiểu Việt Nam.
   - Nút có trạng thái bấm, không bấm được hai lần khi đang gửi.
   - Ảnh lớn được nén, trang đầu tải nhanh trên 4G.
3. Thử trên điện thoại thật: ít nhất một máy Android (Chrome) và một iPhone (Safari). Kiểm tra camera quét QR, chọn ảnh từ thư viện, Web Share, sao chép, nút gọi điện.
4. Hồ sơ demo: phối hợp với Nguyễn Huy để link thật có sẵn 2–3 hồ sơ ở các kịch bản khác nhau. Trang chủ có một dòng nhỏ "Xem hồ sơ mẫu" cho giám khảo bấm thử ngay mà không cần tự chuẩn bị ảnh.
5. Bảo mật cơ bản: không còn `console.log` in dữ liệu người dùng, không lộ biến môi trường bí mật trong bundle (chỉ biến có tiền tố `VITE_` mới vào frontend, và trong đó không có key).
6. Cập nhật phần frontend và deploy trong `README.md`: cách chạy, thư viện đã dùng, công cụ AI đã dùng để viết code.
7. Deploy bản cuối, ghi mã commit đã deploy vào `docs/deploy.md`, gắn tag git `v1.0-submit`.

## Xong khi

- Link thật chạy trọn cả 3 checkpoint trên hai điện thoại.
- Có tag `v1.0-submit` trỏ đúng commit đang chạy.
- Nhóm làm video quay được luôn ngày 02/12 mà không phải chờ sửa gì thêm.
