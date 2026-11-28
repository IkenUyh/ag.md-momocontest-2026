import { useState, type FormEvent } from 'react'
import { SparkleIcon } from '@phosphor-icons/react'
import type { TransferCheckRequest } from '../../api/types'
import { DEMO_BALANCE } from '../../config'
import { formatVnd } from '../../lib/format'
import { Button } from '../ui/Button'
import { DemoBadge } from '../ui/DemoMark'
import { InlineError } from '../ui/InlineError'
import { inputClasses, labelClasses } from '../ui/fieldClasses'

const vnd = new Intl.NumberFormat('vi-VN')

/** Hai giao dịch mẫu để giám khảo thử nhanh hai nhánh: đi thẳng và bị hỏi. */
const SAMPLES: { label: string; value: Omit<TransferCheckRequest, 'case_id'> }[] = [
  {
    label: 'Trả tiền hàng 150.000 đ',
    value: {
      amount: 150_000,
      recipient_name: 'Tạp hóa Cô Giả',
      recipient_account: '0900 000 002',
      note: 'Tien hang thang 11',
    },
  },
  {
    label: 'Chuyển 45 triệu cho người lạ',
    value: {
      amount: 45_000_000,
      recipient_name: 'TRAN VAN GIA',
      recipient_account: '0000 1111 2222',
      note: 'chuyen tien xac minh ho so',
    },
  },
]

type Body = Omit<TransferCheckRequest, 'case_id'>

type Props = {
  busy: boolean
  /** Lỗi khi gửi kiểm tra giao dịch. Form giữ nguyên dữ liệu đã nhập. */
  error: unknown
  onRetry?: () => void
  caseTitle?: string
  /** Dữ liệu điền sẵn khi mở bằng `?demo=` */
  initial?: Body
  notice?: string
  onUseSample?: () => void
  onSubmit: (body: Body) => void
}

export function TransferForm({
  busy,
  error,
  onRetry,
  caseTitle,
  initial,
  notice,
  onUseSample,
  onSubmit,
}: Props) {
  const [account, setAccount] = useState(initial?.recipient_account ?? '')
  const [name, setName] = useState(initial?.recipient_name ?? '')
  const [amountText, setAmountText] = useState(initial ? vnd.format(initial.amount) : '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [problem, setProblem] = useState<string | null>(null)

  const amount = Number(amountText.replace(/\D/g, '')) || 0

  function fill(v: Body) {
    setAccount(v.recipient_account)
    setName(v.recipient_name)
    setAmountText(vnd.format(v.amount))
    setNote(v.note)
    setProblem(null)
    onUseSample?.()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!account.trim())
      return setProblem('Bạn nhập số tài khoản hoặc số điện thoại người nhận nhé.')
    if (!name.trim()) return setProblem('Bạn nhập tên người nhận nhé.')
    if (amount <= 0) return setProblem('Bạn nhập số tiền muốn chuyển nhé.')
    if (amount > DEMO_BALANCE) return setProblem('Số dư không đủ cho giao dịch này.')
    setProblem(null)
    onSubmit({
      amount,
      recipient_account: account.trim(),
      recipient_name: name.trim(),
      note: note.trim(),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {notice && (
        <p className="flex gap-2 rounded-lg bg-brand-50 px-4 py-3 text-md text-brand-900">
          <SparkleIcon
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-brand-strong"
            weight="duotone"
          />
          {notice}
        </p>
      )}
      {caseTitle && (
        <p className="rounded-lg bg-brand-50 px-4 py-3 text-md text-brand-900">
          Giao dịch gắn với hồ sơ <span className="font-semibold">{caseTitle}</span>. Trợ lý sẽ dùng
          những gì đã biết trong hồ sơ để xem giúp bạn.
        </p>
      )}

      <div className="flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-md font-semibold text-brand-strong">
            <SparkleIcon aria-hidden className="size-5" weight="duotone" />
            Thử nhanh với giao dịch mẫu
          </p>
          <DemoBadge />
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => fill(s.value)}
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-full bg-brand-50 px-4 text-md font-medium text-brand-900 shadow-[inset_0_0_0_1.5px_var(--color-brand-200)] transition-[background-color,scale] duration-150 hover:bg-brand-100 active:scale-[0.96]"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-card">
        <div className="flex flex-col gap-2">
          <label htmlFor="tf-account" className={labelClasses}>
            Số tài khoản hoặc số điện thoại
          </label>
          <input
            id="tf-account"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ví dụ: 0000 1111 2222"
            disabled={busy}
            className={inputClasses}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="tf-name" className={labelClasses}>
            Tên người nhận
          </label>
          <input
            id="tf-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            placeholder="Tên in trên tài khoản"
            disabled={busy}
            className={inputClasses}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="tf-amount" className={labelClasses}>
            Số tiền
          </label>
          <div className="relative">
            <input
              id="tf-amount"
              value={amountText}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 12)
                setAmountText(digits ? vnd.format(Number(digits)) : '')
              }}
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              disabled={busy}
              className={`${inputClasses} pr-10 text-xl font-semibold tabular-nums`}
            />
            <span
              aria-hidden
              className="absolute top-1/2 right-4 -translate-y-1/2 text-lg text-ink-muted"
            >
              đ
            </span>
          </div>
          <p className="text-md text-ink-muted">Số dư: {formatVnd(DEMO_BALANCE)} (tiền giả lập)</p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="tf-note" className={labelClasses}>
            Lời nhắn
          </label>
          <input
            id="tf-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            placeholder="Không bắt buộc"
            disabled={busy}
            className={inputClasses}
          />
        </div>
      </div>

      {problem ? (
        <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-md text-danger">
          {problem}
        </p>
      ) : (
        error != null && !busy && <InlineError error={error} onRetry={onRetry} />
      )}

      <Button type="submit" size="lg" block loading={busy}>
        {busy ? 'Đang kiểm tra' : 'Tiếp tục'}
      </Button>
    </form>
  )
}
