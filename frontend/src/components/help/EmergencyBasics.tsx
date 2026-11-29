import { FirstAidKitIcon } from '@phosphor-icons/react'
import { CallButtons } from '../ui/CallButtons'

/*
  Các bước khẩn cấp cơ bản khi chưa có hồ sơ, không cần AI.
  Chỉ chỉ tới kênh chính thức, không hứa lấy lại tiền.
  Số tổng đài ví là số giả lập của sản phẩm dự thi.
*/
const BASICS = [
  'Gọi ngay tổng đài ví để tra soát giao dịch. Tổng đài ví (giả lập): 1900 0000.',
  'Gọi ngân hàng của tài khoản nhận, đề nghị phong tỏa tài khoản đó. Số tổng đài in ở mặt sau thẻ hoặc trên trang web chính thức của ngân hàng.',
  'Nếu đã cài ứng dụng theo link của người lạ: tắt mạng, gỡ ứng dụng, đổi mật khẩu ví và ngân hàng bằng một máy khác.',
  'Đừng xóa tin nhắn với kẻ gian. Đến công an phường, xã nơi bạn ở để trình báo. Khẩn cấp gọi 113.',
]

export function EmergencyBasics() {
  return (
    <section
      aria-labelledby="khan-cap"
      className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-raised"
    >
      <h2 id="khan-cap" className="flex items-center gap-2 text-lg font-bold text-danger">
        <FirstAidKitIcon aria-hidden className="size-6" weight="duotone" />
        Làm ngay, chưa cần hồ sơ
      </h2>
      <ol className="flex flex-col gap-3">
        {BASICS.map((b, i) => (
          <li key={i} className="flex gap-3">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-full bg-danger text-md font-semibold text-on-danger tabular-nums"
            >
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <p>{b}</p>
              <CallButtons text={b} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
