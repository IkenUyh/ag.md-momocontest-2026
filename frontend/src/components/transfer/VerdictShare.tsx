import { useState } from 'react'
import { CheckIcon, UsersThreeIcon } from '@phosphor-icons/react'
import type { TransferVerdict } from '../../api/types'
import { formatVnd } from '../../lib/format'
import { useCopy } from '../../lib/useCopy'
import { SharePanel } from '../help/SharePanel'
import { Button } from '../ui/Button'

type Props = {
  verdict: TransferVerdict
  amount: number
  recipientName: string
}

const HEADING = 'Hỏi ý kiến người thân'
const CTA = 'Gửi cho người thân xem trước'

/*
  Người dùng gửi kết luận cho người thân xem trước khi tự quyết.
  Có hồ sơ: tạo link tóm tắt qua API chia sẻ (không có ảnh, số tài khoản hay số điện thoại).
  Không có hồ sơ (hiếm, ví dụ khi BE không mở được hồ sơ): gửi lời nhắn chữ qua bảng chia sẻ của điện thoại.
  Lời nhắn chỉ có số tiền, tên người nhận và nhận xét của trợ lý, không có số tài khoản.
*/
export function VerdictShare({ verdict, amount, recipientName }: Props) {
  const message =
    `Mình sắp chuyển ${formatVnd(amount)} cho ${recipientName}. ` +
    `Trợ lý của ví nhận xét: ${verdict.explanation} ` +
    'Bạn xem giúp mình trước khi mình quyết định nhé.'

  if (verdict.case_id) {
    return (
      <SharePanel
        caseId={verdict.case_id}
        heading={HEADING}
        intro="Trước khi quyết định, bạn gọi cho một người thân bạn tin, hoặc gửi họ link tóm tắt giao dịch này. Link không có ảnh, số tài khoản hay số điện thoại, và tự hết hạn sau 7 ngày."
        ctaLabel={CTA}
        ctaIcon={false}
        shareText={message}
      />
    )
  }
  return <TextShare message={message} />
}

function TextShare({ message }: { message: string }) {
  const { copied, copy } = useCopy()
  // Kết quả chép giữ lại trên màn hình, không tắt sau vài giây như chữ trên nút
  const [copyResult, setCopyResult] = useState<'copied' | 'failed' | null>(null)

  async function send() {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ title: 'Nhờ xem giúp giao dịch', text: message })
        return
      } catch (e) {
        // Người dùng tự đóng bảng chia sẻ thì thôi, lỗi khác thì chép vào bộ nhớ tạm
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    setCopyResult((await copy(message)) ? 'copied' : 'failed')
  }

  return (
    <section
      aria-labelledby="hoi-nguoi-than"
      className="flex flex-col gap-3 rounded-xl bg-[linear-gradient(135deg,var(--color-brand-50),var(--color-brand-100))] p-4"
    >
      <h2
        id="hoi-nguoi-than"
        className="flex items-center gap-2 text-lg font-semibold text-brand-900"
      >
        <UsersThreeIcon aria-hidden className="size-6 text-brand-strong" weight="duotone" />
        {HEADING}
      </h2>
      <p className="text-md text-brand-900">
        Trước khi quyết định, bạn gọi cho một người thân bạn tin, hoặc gửi họ lời nhắn kèm nhận xét
        của trợ lý.
      </p>
      {copyResult && (
        <>
          <p className="rounded-lg bg-surface p-3 text-md shadow-card">{message}</p>
          <p role="status" className="text-md text-brand-900">
            {copyResult === 'copied'
              ? 'Đã chép lời nhắn. Bạn dán vào tin nhắn gửi người thân nhé.'
              : 'Máy chưa cho chép tự động. Bạn nhấn giữ vào lời nhắn ở trên để chép.'}
          </p>
        </>
      )}
      <Button
        block
        onClick={() => void send()}
        icon={copied ? <CheckIcon aria-hidden className="size-5" weight="bold" /> : null}
      >
        {CTA}
      </Button>
    </section>
  )
}
