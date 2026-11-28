import type { Case, Report } from '../types'

// Báo cáo giờ vàng giả. Số tổng đài ví là số giả lập, không phải số thật của đơn vị nào.
export function buildReport(c: Case, lostAmount?: number): Report {
  const scenario = c.scenario?.name ?? 'chưa xác định'
  const accounts = c.analysis?.entities.accounts ?? []
  const account = accounts[0] ?? '0000 1111 2222 (Ngân hàng Giả Lập)'
  const amount = lostAmount ?? c.analysis?.entities.amounts.at(-1)
  const amountText = amount ? `${amount.toLocaleString('vi-VN')}đ` : '[số tiền]'

  return {
    golden_hour_steps: [
      {
        order: 1,
        title: 'Gọi ngay tổng đài ví để tra soát giao dịch',
        detail: `Báo số tiền ${amountText}, giờ chuyển và tài khoản nhận để ví hỗ trợ tra soát, tạm khóa nếu còn kịp.`,
        contact: 'Tổng đài ví (giả lập): 1900 0000',
      },
      {
        order: 2,
        title: 'Gọi ngân hàng của tài khoản nhận',
        detail: `Đề nghị phong tỏa tài khoản ${account}. Số tổng đài in ở mặt sau thẻ hoặc trên trang web chính thức của ngân hàng.`,
      },
      {
        order: 3,
        title: 'Gỡ ứng dụng lạ, đổi mật khẩu',
        detail:
          'Nếu đã cài ứng dụng theo link của người lạ, hãy tắt mạng, gỡ ứng dụng, rồi đổi mật khẩu ví và ngân hàng bằng một máy khác.',
      },
      {
        order: 4,
        title: 'Trình báo công an nơi gần nhất',
        detail:
          'Mang theo đơn tố giác soạn sẵn bên dưới, giấy tờ tùy thân và điện thoại còn giữ tin nhắn. Đừng xóa tin nhắn với kẻ gian.',
        contact: 'Công an phường, xã nơi bạn ở. Khẩn cấp gọi 113.',
      },
      {
        order: 5,
        title: 'Báo cho người thân',
        detail: 'Gửi link tóm tắt để người nhà biết chuyện và cảnh giác nếu kẻ gian liên lạc tiếp.',
      },
      {
        order: 6,
        title: 'Cẩn thận bị lừa lần hai',
        detail:
          'Không tin ai hứa lấy lại tiền giúp nếu phải trả phí trước. Chỉ làm việc với ví, ngân hàng và công an.',
      },
    ],
    complaint_text: `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập - Tự do - Hạnh phúc

ĐƠN TỐ GIÁC TỘI PHẠM

Kính gửi: Công an [phường/xã] [tên địa phương]

Tôi tên là: [Họ và tên]
Sinh ngày: [ngày/tháng/năm]
Số CCCD: [số căn cước]
Địa chỉ: [địa chỉ thường trú]
Số điện thoại: [số điện thoại]

Tôi làm đơn này tố giác hành vi lừa đảo chiếm đoạt tài sản theo kịch bản "${scenario}", cụ thể:

Kênh liên lạc: ${c.channel}. Người liên lạc với tôi: "${c.title}".
Số tiền bị chiếm đoạt: ${amountText}.
Tài khoản nhận tiền: ${account}.
Thời điểm chuyển tiền: [ngày giờ chuyển].

Diễn biến: [tóm tắt dòng thời gian từ hồ sơ, AI điền khi có dữ liệu thật].

Tôi gửi kèm ảnh chụp tin nhắn và biên lai chuyển tiền. Đề nghị cơ quan công an xác minh, ngăn chặn và xử lý theo quy định của pháp luật.

Tôi cam đoan những nội dung trên là đúng sự thật.

[Địa điểm], ngày [ngày] tháng [tháng] năm [năm]
Người làm đơn
(Ký, ghi rõ họ tên)`,
    ops_summary: `Hồ sơ ${c.id}, kịch bản ${scenario}, bước ${c.current_step?.index ?? '?'}/${c.current_step?.total ?? '?'}. Tài khoản nhận ${account}. Số tiền ${amountText}. ${c.evidence.length} bằng chứng.`,
    fallback: false,
  }
}
