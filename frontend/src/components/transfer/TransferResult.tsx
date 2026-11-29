import { useState } from 'react'
import { CheckCircleIcon, XCircleIcon } from '@phosphor-icons/react'
import type { TransferCheckRequest } from '../../api/types'
import { formatDateTime, formatVnd } from '../../lib/format'
import { Button, ButtonLink } from '../ui/Button'

type Props = {
  outcome: 'sent' | 'cancelled'
  body: Omit<TransferCheckRequest, 'case_id'>
  caseId: string | null
  /** Giao dịch đi thẳng, trợ lý không hỏi gì */
  passed?: boolean
  /** Người dùng đã chọn chuyển chậm trước đó */
  delayed?: boolean
  onRestart: () => void
}

/** Màn kết quả giả lập. Không có tiền thật được chuyển. */
export function TransferResult({ outcome, body, caseId, passed, delayed, onRestart }: Props) {
  const sent = outcome === 'sent'
  // Giờ ghi trên biên nhận cố định từ lúc màn này hiện ra
  const [at] = useState(() => new Date().toISOString())
  const Icon = sent ? CheckCircleIcon : XCircleIcon

  return (
    <section aria-labelledby="ket-qua" className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-3 rounded-[20px] bg-surface px-4 py-8 text-center shadow-raised">
        <span
          className={
            sent
              ? 'grid size-20 place-items-center rounded-full bg-brand-100 text-brand'
              : 'grid size-20 place-items-center rounded-full bg-ground text-ink-muted'
          }
        >
          <Icon aria-hidden className="size-12" weight="fill" />
        </span>
        <h2 id="ket-qua" className="text-xl font-bold text-brand-900">
          {sent ? 'Đã chuyển tiền' : 'Đã hủy giao dịch'}
        </h2>
        <p className="text-2xl font-bold tabular-nums">{formatVnd(body.amount)}</p>
        <p className="text-md text-ink-muted tabular-nums">
          {sent ? 'tới' : 'không chuyển tới'} {body.recipient_name} · {body.recipient_account}
        </p>
        <p className="text-md text-ink-muted tabular-nums">{formatDateTime(at)}</p>
        <p className="rounded-full bg-ground px-3 py-1 text-md text-ink-muted">
          Giao dịch giả lập, không có tiền thật
        </p>
      </div>

      {passed && (
        <p className="rounded-[16px] bg-brand-50 p-4 text-md text-brand-900">
          Giao dịch bình thường, trợ lý không cần hỏi thêm.
        </p>
      )}
      {!sent && delayed && (
        <p className="rounded-[16px] bg-safe-soft p-4 text-md text-safe">
          Mấy phút chờ vừa giữ lại {formatVnd(body.amount)} cho bạn.
        </p>
      )}
      {!sent && (
        <p className="rounded-[16px] bg-brand-50 p-4 text-md text-brand-900">
          Bạn đã làm đúng. Nếu người kia tiếp tục giục chuyển tiền hoặc đe dọa, bạn ngừng trả lời và
          kể với người thân.
        </p>
      )}
      {sent && caseId && (
        <p className="rounded-[16px] bg-danger-soft p-4 text-md text-danger">
          Nghi mình bị lừa? Mở ngay mục "Tôi vừa bị lừa" để làm việc cần thiết trong giờ đầu.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {caseId && (
          <ButtonLink to={`/cases/${caseId}`} block>
            Xem hồ sơ người nhận
          </ButtonLink>
        )}
        <Button variant="secondary" block onClick={onRestart}>
          Làm giao dịch khác
        </Button>
        <ButtonLink to="/" variant="ghost" block>
          Về trang chủ
        </ButtonLink>
      </div>
    </section>
  )
}
