---
name: Second Look
description: Ví điện tử giả lập có ba điểm chặn lừa đảo, thiết kế cho điện thoại và người dùng lớn tuổi
colors:
  brand-50: "#eef8f5"
  brand-100: "#d7efe9"
  brand-200: "#ace0d3"
  brand-300: "#6fc6b1"
  brand-400: "#23a68e"
  brand: "#00796b"
  brand-strong: "#00594f"
  brand-800: "#0a443d"
  brand-900: "#06302b"
  brand-soft: "#e0f2ef"
  on-brand: "#ffffff"
  backdrop: "#e3e7e9"
  ground: "#f1f5f4"
  surface: "#ffffff"
  ink: "#1a2321"
  ink-muted: "#4a5a57"
  hairline: "#e2e7e6"
  skeleton: "#e3e8e7"
  safe: "#1e6b34"
  safe-soft: "#e2f1e6"
  check: "#8a5300"
  check-soft: "#fff0d4"
  danger: "#c62828"
  danger-strong: "#a01f1f"
  danger-soft: "#fdeceb"
  tile-green-from: "#2bb59b"
  tile-green-to: "#00796b"
  tile-deep-from: "#11705f"
  tile-deep-to: "#06302b"
  tile-red-from: "#ff6a5c"
  tile-red-to: "#cf2a1e"
typography:
  balance:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.3
  heading:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.55
  secondary:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.3
  footnote:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  tile: "18px"
  full: "9999px"
spacing:
  gutter: "16px"
  tap: "48px"
  tap-lg: "56px"
  topbar: "56px"
  navbar: "72px"
  app-max: "480px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.lg}"
    height: "{spacing.tap}"
    padding: "0 20px"
  button-primary-hover:
    backgroundColor: "{colors.brand-strong}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.lg}"
    height: "{spacing.tap}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-brand}"
    rounded: "{rounded.lg}"
    height: "{spacing.tap}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "16px"
  top-bar:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.on-brand}"
    height: "{spacing.topbar}"
  bottom-nav:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    height: "{spacing.navbar}"
  bottom-nav-active:
    backgroundColor: "{colors.brand-100}"
    textColor: "{colors.brand-strong}"
  risk-safe:
    backgroundColor: "{colors.safe-soft}"
    textColor: "{colors.safe}"
    rounded: "{rounded.sm}"
  risk-check:
    backgroundColor: "{colors.check-soft}"
    textColor: "{colors.check}"
    rounded: "{rounded.sm}"
  risk-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    rounded: "{rounded.sm}"
---

# Design System: Second Look

Nguồn gốc của mọi token là khối `@theme` trong `src/index.css`. Khi đổi giá trị, sửa ở đó trước rồi cập nhật file này.

## Overview

Second Look trông như một app ví điện tử Việt Nam bình thường: đầu trang màu thương hiệu, thẻ số dư trắng đè lên, hàng ô tác vụ, banner và thanh điều hướng dưới. Người dùng quen bố cục này nên không phải học lại. Đội chỉ mượn quy ước của loại app này. Logo, màu và chi tiết giao diện của MoMo, ZaloPay hay ngân hàng thật thì không chép.

Người dùng có thể lớn tuổi và thường đang căng thẳng khi mở app. Vì vậy chữ to, tương phản cao, nút rộng, chuyển động nhẹ và lời lẽ bình tĩnh. Màu xanh lá được chia thành nhiều bậc đậm nhạt để giao diện có chiều sâu mà vẫn chỉ một tông. Màu đỏ chỉ dùng cho tình huống nguy hiểm hoặc khi người dùng đã bị lừa.

Đặc điểm chính:

- Một tông xanh lá chín bậc, đỏ dành riêng cho nguy hiểm.
- Chữ thân 17px, không chữ thân nào dưới 16px.
- Mọi vùng chạm cao tối thiểu 48px.
- Mức rủi ro luôn có màu, biểu tượng và chữ đi cùng nhau.
- Khung rộng tối đa 480px, căn giữa trên máy tính.

## Colors

Bảng màu xanh lá đậm nhạt trên nền xám ánh xanh, đỏ cho nguy hiểm, cam nâu cho mức cần kiểm tra.

### Primary

Xanh thương hiệu `brand` (#00796b) dùng cho nút chính, chữ link và biểu tượng đang chọn. Chữ trắng trên nền này đạt 5,3:1.

Các bậc đậm `brand-strong`, `brand-800` và `brand-900` dùng cho thanh trên, nút trong banner, số dư và khối mẹo an toàn. Các bậc nhạt từ `brand-50` tới `brand-300` dùng cho nền banner, dải chứa ô tác vụ, viên nền của mục đang mở trên thanh dưới, và vòng tròn trang trí ở đầu trang.

### Neutral

Nền trang `ground` (#f1f5f4) hơi ánh xanh. Thẻ dùng `surface` trắng. Chữ chính `ink` gần đen, chữ phụ `ink-muted` đạt 6,6:1 trên nền trang. Trên máy tính, phần ngoài khung app dùng `backdrop` đậm hơn một chút.

### Mức rủi ro

- An toàn: chữ `safe` trên nền `safe-soft`, biểu tượng khiên có dấu tích.
- Cần kiểm tra: chữ `check` trên nền `check-soft`, biểu tượng tam giác cảnh báo.
- Nguy hiểm: chữ `danger` trên nền `danger-soft`, biểu tượng bát giác cảnh báo.

Ba cặp này đều đạt trên 5,5:1.

### Ô tác vụ

Ô tác vụ ở trang chủ dùng nền chuyển màu từ sáng (trên trái) sang đậm (dưới phải) với biểu tượng trắng: xanh tươi cho Chuyển tiền, xanh rất đậm cho Hồ sơ nghi vấn, đỏ cho Tôi vừa bị lừa. Nhãn chữ bên dưới mới là thứ mang nghĩa, màu chỉ giúp nhận ra nhanh.

### Quy tắc màu

Không thêm màu ngoài các bậc xanh, đỏ nguy hiểm và màu mức rủi ro. Không dùng hồng hoặc tím vì đó là màu nhận diện của MoMo. Chữ trên nền màu không được dùng xám, phải dùng một bậc nhạt cùng tông với nền.

## Typography

Font chữ: Be Vietnam Pro (tự host qua `@fontsource`, dấu tiếng Việt hiển thị chuẩn). Dùng các độ đậm 400, 500, 600 và 700.

Thứ bậc:

- Số dư: 28px, đậm 600, dùng số đều độ rộng (`tabular-nums`).
- Tiêu đề lớn: 22px, đậm 600.
- Tiêu đề mục và tên thẻ: 19px, đậm 600.
- Thân bài: 17px, đậm 400, dòng cao 1,55.
- Dòng phụ: 16px. Đây là mức tối thiểu cho mọi chữ người dùng cần đọc.
- Nhãn thanh điều hướng: 15px, đậm 500, luôn đi kèm biểu tượng.
- Chân trang: 14px. Chỉ dùng cho dòng ghi chú sản phẩm dự thi.

Tiêu đề dùng `text-wrap: balance`, đoạn văn dùng `text-wrap: pretty`. Không in đậm 700 tràn lan. Độ đậm 600 đủ cho tiêu đề.

## Layout

Thiết kế ở 390px trước, kiểm lại ở 360px và 430px. Lề hai bên 16px. Khung app rộng tối đa 480px và căn giữa trên máy tính.

Khoảng cách theo bội của 4px, thường dùng 8, 12, 16 và 24px. Các thẻ trong một nhóm cách nhau 12px. Các nhóm cách nhau 24px.

Thanh trên cao 56px và dính ở đầu trang. Trang chủ hiện logo cùng tên ví, trang con hiện nút quay lại và tên trang ở giữa. Thanh dưới cao 72px, cố định ở đáy, có bốn mục và cộng thêm vùng an toàn của iPhone. Trang người thân (`/share/:token`) và trang đội vận hành (`/ops`) không có thanh dưới.

Trang chủ: đầu trang màu thương hiệu kèm lời chào, thẻ số dư đè lên 64px, dải ô tác vụ ba cột, rồi mục "Chống lừa đảo" gồm banner, thẻ đỏ và khối mẹo an toàn.

## Elevation & Depth

Độ nổi dùng bóng mềm có độ lệch theo chiều dọc, không dùng viền để giả độ nổi.

- `shadow-card`: thẻ thường.
- `shadow-raised`: thẻ số dư đè lên đầu trang.
- `shadow-bar`: bóng ngược lên trên của thanh dưới.

Nút đặc và ô tác vụ có viền sáng mảnh ở mép trên (`inset 0 1px 0` trắng mờ) và bóng cùng màu với nền. Khi nhấn, bóng thu lại.

## Shapes

Bo góc 8px cho nhãn rủi ro, 16px cho nút và thẻ thường, 20px cho thẻ lớn (thẻ số dư, banner), 18px cho ô tác vụ. Nút kiểu viên thuốc (bo tròn hẳn) chỉ dùng cho nút nằm trong banner và viên nền ở thanh dưới.

Biểu tượng lấy từ Phosphor Icons, không trộn thư viện khác:

- Ô tác vụ và biểu tượng lớn: kiểu `duotone`.
- Thanh dưới: `regular` khi chưa chọn, `fill` khi đang chọn.
- Biểu tượng nhỏ trong nút và mũi tên: `bold`.
- Nhãn mức rủi ro: `fill`.

Hình minh hoạ (như điện thoại kèm kính lúp ở banner hồ sơ) do đội tự vẽ bằng SVG, dùng các bậc xanh và cam cảnh báo.

## Components

Component dùng chung nằm trong `src/components/ui/`. Có thể xem tất cả ở route `/dev/ui`.

- Nút (`Button`, `ButtonLink`) có bốn kiểu: chính (xanh), viền, nguy hiểm (đỏ) và trong suốt. Có hai cỡ, cao 48px và 56px, và trạng thái đang xử lý hiện vòng quay. Khi nhấn, nút co về 96%.
- Thẻ (`Card`): nền trắng, bo 16px, bóng `card`.
- Nhãn mức rủi ro (`RiskBadge`): màu, biểu tượng và chữ luôn đi cùng nhau. Trình đọc màn hình đọc thêm "Mức rủi ro:" ở trước.
- Đang tải (`Skeleton`, `SkeletonList`): khối xám nhấp nháy nhẹ, trình đọc màn hình chỉ nghe "Đang tải".
- Lỗi (`ErrorState`): biểu tượng, tiêu đề, lời nhắn tiếng Việt lấy từ `ApiError.message`, và nút "Thử lại".
- Trống (`EmptyState`): biểu tượng trong vòng tròn xanh nhạt, tiêu đề, mô tả và một hành động gợi ý.

Chuyển động theo motion token của transitions.dev: nội dung trang trượt lên 8px trong 250ms khi đổi route, nút co lại khi nhấn, skeleton nhấp nháy trong 1 giây. Mọi chuyển động tắt khi người dùng bật giảm chuyển động (`prefers-reduced-motion`).

## Do's and Don'ts

Nên:

- Giữ chữ thân từ 16px trở lên và vùng chạm từ 48px trở lên.
- Luôn ghi mức rủi ro bằng chữ và biểu tượng, màu chỉ đi kèm.
- Dùng các bậc xanh để tạo đậm nhạt trước khi nghĩ tới màu mới.
- Viết lời nhắn bình tĩnh, xưng "bạn", nói rõ việc tiếp theo cần làm.
- Đo tương phản (tối thiểu 4,5:1 cho chữ thường) mỗi khi đổi màu.

Không nên:

- Dùng logo, màu nhận diện hay giao diện chép từ MoMo, ZaloPay, Facebook hay ngân hàng thật.
- Dùng hồng hoặc tím.
- Dùng chữ xám trên nền màu.
- Chặn cứng người dùng hoặc dọa họ. Màu đỏ chỉ dành cho tình huống thật sự nguy hiểm.
- Dùng `transition: all` hay thêm hiệu ứng chuyển động cho mọi thứ.
- Trộn thêm thư viện biểu tượng thứ hai.
