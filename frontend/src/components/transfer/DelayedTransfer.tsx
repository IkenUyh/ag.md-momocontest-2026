import { useEffect, useState } from 'react'
import { HourglassMediumIcon, PhoneCallIcon } from '@phosphor-icons/react'
import type { TransferCheckRequest, TransferVerdict } from '../../api/types'
import { formatDateTime, formatVnd } from '../../lib/format'
import { loadTrustedContact, telHref } from '../../lib/trustedContact'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/buttonClasses'
import { InlineError } from '../ui/InlineError'
import { CallRelativeCard } from './CallRelativeCard'
import { VerdictShare } from './VerdictShare'

type Props = {
  verdict: TransferVerdict
  body: Omit<TransferCheckRequest, 'case_id'>
  /** Giờ tiền đi, do máy chủ đặt */
  scheduledAt: string
  busy?: boolean
  error?: unknown
  onCancel: () => void
  onSendNow: () => void
  /** Hết giờ chờ mà người dùng không hủy: tiền đã đi */
  onElapsed: () => void
}

function remainingMs(scheduledAt: string) {
  return Math.max(0, Date.parse(scheduledAt) - Date.now())
}

function formatCountdown(ms: number) {
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
  Chuyển chậm: tiền chờ một khoảng rồi mới đi, hủy được trong lúc chờ.
  Kẻ gian thắng nhờ giục chuyển ngay. Khoảng chờ trả lại cho người dùng thời gian gọi người
  thân và tự kiểm chứng, mà vẫn không chặn cứng quyết định của họ.
*/
export function DelayedTransfer({
  verdict,
  body,
  scheduledAt,
  busy = false,
  error,
  onCancel,
  onSendNow,
  onElapsed,
}: Props) {
  const [left, setLeft] = useState(() => remainingMs(scheduledAt))
  const [confirmNow, setConfirmNow] = useState(false)
  const [contact] = useState(() => loadTrustedContact())

  // Màn kết luận dài, người dùng đang ở cuối trang: đưa lên đầu để thấy đồng hồ
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setLeft(remainingMs(scheduledAt)), 1000)
    return () => window.clearInterval(id)
  }, [scheduledAt])

  useEffect(() => {
    if (left === 0) onElapsed()
  }, [left, onElapsed])

  return (
    <section aria-labelledby="chuyen-cham" className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 rounded-[20px] bg-[linear-gradient(160deg,var(--color-check-soft),var(--color-surface)_70%)] px-4 py-6 text-center shadow-raised">
        <span className="grid size-14 place-items-center rounded-full bg-surface text-check">
          <HourglassMediumIcon aria-hidden className="size-8" weight="duotone" />
        </span>
        <h2 id="chuyen-cham" className="text-xl font-bold text-brand-900">
          Tiền chưa rời ví
        </h2>
        {/* Chỉ đọc cho trình đọc màn hình theo từng phút, không đọc mỗi giây */}
        <p
          className="text-[2.75rem] leading-none font-bold text-brand-900 tabular-nums"
          aria-hidden
        >
          {formatCountdown(left)}
        </p>
        <p className="sr-only" aria-live="polite">
          Còn {Math.ceil(left / 60000)} phút trước khi tiền chuyển đi
        </p>
        <p className="text-md text-ink-muted tabular-nums">
          {formatVnd(body.amount)} tới {body.recipient_name} sẽ chuyển lúc{' '}
          {formatDateTime(scheduledAt)} nếu bạn không hủy.
        </p>
      </div>

      <div className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card">
        <p className="font-bold text-brand-900">Dùng mấy phút này để chắc chắn</p>
        <p className="text-md">
          Người lừa đảo luôn giục chuyển ngay, vì chỉ cần vài phút bình tĩnh là bạn nhận ra điều bất
          thường.
        </p>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-md">
          <li>Gọi một người thân, kể cho họ nghe bạn sắp chuyển tiền cho ai và vì sao.</li>
          <li>
            Tự gọi lại cho người kia bằng số bạn biết từ trước, hoặc tới tận nơi hỏi, không dùng số
            họ đưa.
          </li>
          <li>Nếu người kia giục, dọa, hay dặn đừng kể với ai: hủy giao dịch ngay.</li>
        </ol>
        {contact && !verdict.isolation && (
          <a
            href={telHref(contact.phone)}
            className={buttonClasses({ variant: 'secondary', block: true })}
          >
            <PhoneCallIcon aria-hidden className="size-5" weight="fill" />
            Gọi {contact.name || contact.phone}
          </a>
        )}
      </div>

      {verdict.isolation && <CallRelativeCard alert={verdict.isolation} />}

      <VerdictShare verdict={verdict} amount={body.amount} recipientName={body.recipient_name} />

      <div className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card">
        {error != null && <InlineError error={error} />}
        <Button block size="lg" disabled={busy} onClick={onCancel}>
          Hủy giao dịch
        </Button>
        {confirmNow ? (
          <>
            <p className="text-md text-danger">
              Tiền đã chuyển cho kẻ gian rất khó lấy lại. Bạn vẫn muốn chuyển ngay, không chờ?
            </p>
            <Button variant="danger" block disabled={busy} onClick={onSendNow}>
              Chuyển ngay bây giờ
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={() => setConfirmNow(false)}>
              Thôi, cứ chờ
            </Button>
          </>
        ) : (
          <Button variant="ghost" block disabled={busy} onClick={() => setConfirmNow(true)}>
            Không chờ, chuyển ngay
          </Button>
        )}
      </div>
    </section>
  )
}
