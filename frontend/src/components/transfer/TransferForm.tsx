import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeftIcon,
  BankIcon,
  CaretDownIcon,
  CaretRightIcon,
  QrCodeIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  SparkleIcon,
  WalletIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import { Link, useNavigate } from 'react-router-dom'
import { useLookup } from '../../api/queries'
import type { TransferCheckRequest } from '../../api/types'
import { DEMO_BALANCE } from '../../config'
import { cn } from '../../lib/cn'
import { formatVnd, numberToVietnameseWords } from '../../lib/format'
import { classifyQrPayload, decodeQr } from '../../lib/qr'
import { Button } from '../ui/Button'
import { DemoBadge } from '../ui/DemoMark'
import { InlineError } from '../ui/InlineError'
import { inputClasses, labelClasses } from '../ui/fieldClasses'
import {
  AMOUNT_CHIPS,
  DEFAULT_TRANSFER_NOTE,
  DEMO_BANKS,
  findDemoBankByBin,
  NOTE_MAX_LENGTH,
  QUICK_RECIPIENTS,
  type DemoBank,
  type QuickRecipient,
} from './demoBanks'

const vnd = new Intl.NumberFormat('vi-VN')

type Body = Omit<TransferCheckRequest, 'case_id'>

export type TransferFormInitial = Partial<Body> & {
  bankBin?: string
}

/** Hai giao dịch mẫu để giám khảo thử nhanh hai nhánh: đi thẳng và bị hỏi. */
const SAMPLES: {
  label: string
  channel: 'wallet' | 'bank'
  bankBin?: string
  value: Body
}[] = [
  {
    label: 'Trả tiền hàng 150.000 đ',
    channel: 'wallet',
    value: {
      amount: 150_000,
      recipient_name: 'Tạp hóa Cô Giả',
      recipient_account: '0900 000 002',
      note: 'Tien hang thang 11',
    },
  },
  {
    label: 'Chuyển 45 triệu cho người lạ',
    channel: 'bank',
    bankBin: '970401',
    value: {
      amount: 45_000_000,
      recipient_name: 'TRAN VAN GIA',
      recipient_account: '0000 1111 2222',
      note: 'chuyen tien xac minh ho so',
    },
  },
]

type Props = {
  busy: boolean
  /** Lỗi khi gửi kiểm tra giao dịch. Form giữ nguyên dữ liệu đã nhập. */
  error: unknown
  onRetry?: () => void
  caseTitle?: string
  /** Dữ liệu điền sẵn khi mở bằng `?demo=` hoặc từ màn quét QR */
  initial?: TransferFormInitial
  notice?: string
  onUseSample?: () => void
  onSubmit: (body: Body) => void
}

function isPhoneLike(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  return digits.startsWith('09') && digits.length >= 9 && digits.length <= 11
}

function isLookupReady(value: string): string {
  const trimmed = value.trim()
  const compact = trimmed.replace(/[\s-]+/g, '')
  const digits = compact.replace(/\D/g, '').length
  return compact.length >= 6 && digits >= 6 ? trimmed : ''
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
  const navigate = useNavigate()
  const qrInputRef = useRef<HTMLInputElement>(null)
  const hasInitialAccount = Boolean(initial?.recipient_account)

  const [step, setStep] = useState<'pick' | 'input'>(hasInitialAccount ? 'input' : 'pick')
  const [channel, setChannel] = useState<'wallet' | 'bank'>(() => {
    if (initial?.bankBin) return 'bank'
    if (initial?.recipient_account && isPhoneLike(initial.recipient_account)) return 'wallet'
    return 'bank'
  })
  const [selectedBank, setSelectedBank] = useState<DemoBank>(() =>
    findDemoBankByBin(initial?.bankBin),
  )
  const [bankPickerOpen, setBankPickerOpen] = useState(false)

  const [quickSearch, setQuickSearch] = useState('')
  const [pasteNotice, setPasteNotice] = useState<string | null>(null)
  const [qrBusy, setQrBusy] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)

  const [account, setAccount] = useState(initial?.recipient_account ?? '')
  const [name, setName] = useState(initial?.recipient_name ?? '')
  const [amountText, setAmountText] = useState(
    initial?.amount && initial.amount > 0 ? vnd.format(initial.amount) : '',
  )
  const [note, setNote] = useState(
    (initial?.note ?? DEFAULT_TRANSFER_NOTE).slice(0, NOTE_MAX_LENGTH),
  )
  const [problem, setProblem] = useState<string | null>(null)

  // Debounce 400ms để gọi /api/lookup khi người dùng nhập xong số tài khoản hoặc SĐT
  const lookupCandidate = isLookupReady(account)
  const [debouncedAccount, setDebouncedAccount] = useState(lookupCandidate)
  useEffect(() => {
    if (!lookupCandidate) return
    const timer = window.setTimeout(() => setDebouncedAccount(lookupCandidate), 400)
    return () => window.clearTimeout(timer)
  }, [lookupCandidate])

  const activeLookupQuery = lookupCandidate ? debouncedAccount : ''
  const lookupQuery = useLookup(activeLookupQuery)
  const amount = Number(amountText.replace(/\D/g, '')) || 0
  const amountWords = numberToVietnameseWords(amount)

  function openInputStep(next: {
    channel?: 'wallet' | 'bank'
    bank?: DemoBank
    account?: string
    name?: string
    amount?: number
    note?: string
  }) {
    if (next.channel) setChannel(next.channel)
    if (next.bank) setSelectedBank(next.bank)
    if (next.account !== undefined) setAccount(next.account)
    if (next.name !== undefined) setName(next.name)
    if (next.amount !== undefined) {
      setAmountText(next.amount > 0 ? vnd.format(next.amount) : '')
    }
    if (next.note !== undefined) {
      setNote(next.note.slice(0, NOTE_MAX_LENGTH))
    }
    setBankPickerOpen(false)
    setProblem(null)
    setStep('input')
  }

  function pickQuickRecipient(item: QuickRecipient) {
    openInputStep({
      channel: item.channel,
      bank: item.bankBin ? findDemoBankByBin(item.bankBin) : undefined,
      account: item.account,
      name: item.name,
      note: DEFAULT_TRANSFER_NOTE,
    })
    if (item.isDemoCase) {
      onUseSample?.()
    }
  }

  function fillSample(sample: (typeof SAMPLES)[number]) {
    onUseSample?.()
    openInputStep({
      channel: sample.channel,
      bank: sample.bankBin ? findDemoBankByBin(sample.bankBin) : undefined,
      account: sample.value.recipient_account,
      name: sample.value.recipient_name,
      amount: sample.value.amount,
      note: sample.value.note,
    })
  }

  async function handlePaste() {
    setQrError(null)
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setPasteNotice('Trình duyệt chưa hỗ trợ nút dán nhanh, bạn nhấn giữ ô nhập để dán nhé.')
      return
    }
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) {
        setPasteNotice('Bộ nhớ tạm đang trống, chưa có số để dán.')
        return
      }
      setQuickSearch(text)
      setPasteNotice(null)
    } catch {
      setPasteNotice('Chưa có quyền đọc bộ nhớ tạm, bạn nhấn giữ ô nhập để dán nhé.')
    }
  }

  async function handlePickQrFile(file: File | undefined) {
    if (!file) return
    setQrError(null)
    setPasteNotice(null)
    setQrBusy(true)
    try {
      const raw = await decodeQr(file)
      if (!raw) {
        setQrError('Không tìm thấy mã QR trong ảnh này. Bạn thử chọn ảnh rõ hơn nhé.')
        return
      }
      const payload = classifyQrPayload(raw)
      if (payload.kind === 'vietqr') {
        openInputStep({
          channel: 'bank',
          bank: findDemoBankByBin(payload.data.bin),
          account: payload.data.account,
          name: payload.data.recipientName ?? '',
          amount: payload.data.amount,
          note: payload.data.note ?? DEFAULT_TRANSFER_NOTE,
        })
        return
      }
      if (payload.kind === 'link') {
        navigate(`/lookup?q=${encodeURIComponent(payload.url)}`)
        return
      }
      const digits = payload.text.replace(/\D/g, '')
      if (digits.length >= 6) {
        openInputStep({
          channel: isPhoneLike(payload.text) ? 'wallet' : 'bank',
          account: payload.text,
        })
        return
      }
      setQuickSearch(payload.text)
      setPasteNotice('Đã đọc nội dung từ mã QR vào ô tìm kiếm.')
    } catch {
      setQrError('Chưa đọc được ảnh này. Bạn chọn ảnh PNG hoặc JPG khác nhé.')
    } finally {
      setQrBusy(false)
      if (qrInputRef.current) qrInputRef.current.value = ''
    }
  }

  function handleQuickSearchContinue() {
    const trimmed = quickSearch.trim()
    if (!trimmed) return
    openInputStep({
      channel: isPhoneLike(trimmed) ? 'wallet' : 'bank',
      account: trimmed,
    })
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

  if (step === 'pick') {
    return (
      <div className="flex flex-col gap-4 pb-4">
        {notice && (
          <p className="flex gap-2 rounded-[16px] bg-brand-50 px-4 py-3 text-md text-brand-900">
            <SparkleIcon
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-brand-strong"
              weight="duotone"
            />
            {notice}
          </p>
        )}
        {caseTitle && (
          <p className="rounded-[16px] bg-brand-50 px-4 py-3 text-md text-brand-900">
            Giao dịch gắn với hồ sơ <span className="font-semibold">{caseTitle}</span>. Trợ lý sẽ
            dùng những gì đã biết trong hồ sơ để xem giúp bạn.
          </p>
        )}

        {/* Ô viên thuốc nhập SĐT/STK + nút Dán + nút chọn ảnh QR */}
        <section aria-label="Tìm người nhận" className="flex flex-col gap-2">
          <div className="flex min-h-13 items-center gap-1.5 rounded-full border-[1.5px] border-hairline bg-surface pr-1.5 pl-3.5 shadow-card transition-[border-color,box-shadow] duration-150 focus-within:border-brand">
            <MagnifyingGlassIcon
              aria-hidden
              className="size-5 shrink-0 text-ink-muted"
              weight="bold"
            />
            <label htmlFor="tf-quick-search" className="sr-only">
              Nhập SĐT hoặc số tài khoản tại đây
            </label>
            <input
              id="tf-quick-search"
              value={quickSearch}
              onChange={(e) => {
                setQuickSearch(e.target.value)
                if (pasteNotice) setPasteNotice(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickSearch.trim()) {
                  e.preventDefault()
                  handleQuickSearchContinue()
                }
              }}
              placeholder="Nhập SĐT/STK"
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-ink outline-none placeholder:text-ink-muted"
            />
            <button
              type="button"
              onClick={() => void handlePaste()}
              className="min-h-11 shrink-0 rounded-full bg-brand-50 px-3.5 text-sm font-semibold text-brand-strong transition-[background-color,scale] duration-150 hover:bg-brand-100 active:scale-[0.96]"
            >
              Dán
            </button>
            <span aria-hidden className="h-5 w-px bg-hairline" />
            <button
              type="button"
              disabled={qrBusy}
              onClick={() => qrInputRef.current?.click()}
              aria-label="Chọn ảnh QR"
              title="Chọn ảnh QR"
              className="grid size-11 shrink-0 place-items-center rounded-full text-brand transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96] disabled:opacity-50"
            >
              <QrCodeIcon aria-hidden className="size-6" weight="duotone" />
            </button>
            <input
              ref={qrInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void handlePickQrFile(e.target.files?.[0])}
            />
          </div>

          {quickSearch.trim().length > 0 && (
            <button
              type="button"
              onClick={handleQuickSearchContinue}
              className="flex min-h-12 items-center justify-between gap-2 rounded-[16px] bg-surface px-4 py-2.5 text-left text-md font-semibold text-brand-strong shadow-card transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.98]"
            >
              <span className="truncate">Chuyển tới số {quickSearch.trim()}</span>
              <CaretRightIcon aria-hidden className="size-5 shrink-0" weight="bold" />
            </button>
          )}
          {pasteNotice && <p className="px-1 text-sm text-ink-muted">{pasteNotice}</p>}
          {qrBusy && <p className="px-1 text-sm text-ink-muted">Đang đọc mã QR từ ảnh...</p>}
          {qrError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {qrError}
            </p>
          )}
        </section>

        {/* Chuyển tiền đến: 2 thẻ Ví khác / Ngân hàng + hàng ngân hàng cuộn ngang */}
        <section
          aria-labelledby="chuyen-den-heading"
          className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
            <h2
              id="chuyen-den-heading"
              className="text-lg font-bold whitespace-nowrap text-brand-900"
            >
              Chuyển tiền đến
            </h2>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ai">
              Bảo mật bởi AI
              <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => openInputStep({ channel: 'wallet', account: '', name: '' })}
              className="flex items-center gap-2 rounded-[12px] bg-brand-50 p-2.5 text-left ring-1 ring-brand-200/80 transition-[background-color,scale] duration-150 hover:bg-brand-100/70 active:scale-[0.97]"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-[8px] bg-surface text-brand shadow-card">
                <WalletIcon aria-hidden className="size-5" weight="duotone" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-brand-900">Ví khác</span>
                <span className="block text-xs text-ink-muted">SĐT ví demo</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                openInputStep({
                  channel: 'bank',
                  bank: DEMO_BANKS[0],
                  account: '',
                  name: '',
                })
              }
              className="flex items-center gap-2 rounded-[12px] bg-info-soft p-2.5 text-left ring-1 ring-info/20 transition-[background-color,scale] duration-150 hover:brightness-97 active:scale-[0.97]"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-[8px] bg-surface text-info shadow-card">
                <BankIcon aria-hidden className="size-5" weight="duotone" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-brand-900">Ngân hàng</span>
                <span className="block text-xs text-ink-muted tabular-nums">Chuyển 24/7</span>
              </span>
            </button>
          </div>

          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pt-1 pb-0.5 no-scrollbar">
            {DEMO_BANKS.map((bank) => (
              <button
                key={bank.bin}
                type="button"
                onClick={() => openInputStep({ channel: 'bank', bank, account: '', name: '' })}
                className="flex w-[72px] shrink-0 flex-col items-center gap-1.5 rounded-[14px] py-1.5 text-center transition-[background-color,scale] duration-150 hover:bg-ground active:scale-[0.96]"
              >
                <span
                  aria-hidden
                  style={{
                    backgroundImage: `linear-gradient(145deg, ${bank.colorFrom}, ${bank.colorTo})`,
                  }}
                  className="grid size-12 place-items-center rounded-full text-xs font-bold tracking-tight text-white shadow-card"
                >
                  {bank.code}
                </span>
                <span className="line-clamp-2 text-xs leading-tight font-medium text-ink">
                  {bank.name}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Chọn chuyển nhanh: 3 người nhận giả (có tài khoản hồ sơ mẫu) */}
        <section
          aria-labelledby="chuyen-nhanh-heading"
          className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
            <h2
              id="chuyen-nhanh-heading"
              className="text-lg font-bold whitespace-nowrap text-brand-900"
            >
              Chọn chuyển nhanh
            </h2>
            <DemoBadge className="min-h-7 shrink-0 text-xs whitespace-nowrap" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {QUICK_RECIPIENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pickQuickRecipient(item)}
                className="flex flex-col items-center gap-1.5 rounded-[12px] bg-ground/70 px-2 py-3 text-center transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
              >
                <span
                  aria-hidden
                  style={{ backgroundColor: item.avatarBg }}
                  className="grid size-12 place-items-center rounded-full text-base font-bold text-white shadow-card"
                >
                  {item.initials}
                </span>
                <span className="line-clamp-2 text-xs leading-tight font-semibold text-brand-900">
                  {item.name}
                </span>
                <span className="text-xs leading-tight font-medium text-ink-muted">
                  {item.subtitle}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Giữ các mẫu demo hiện có để thử nhanh 2 nhánh */}
        <section
          aria-labelledby="mau-demo-heading"
          className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card"
        >
          <p
            id="mau-demo-heading"
            className="flex items-center gap-1.5 text-md font-semibold text-brand-strong"
          >
            <SparkleIcon aria-hidden className="size-5" weight="duotone" />
            Thử nhanh với giao dịch mẫu
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => fillSample(s)}
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-full bg-brand-50 px-4 text-md font-medium text-brand-900 shadow-[inset_0_0_0_1.5px_var(--color-brand-200)] transition-[background-color,scale] duration-150 hover:bg-brand-100 active:scale-[0.96]"
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    )
  }

  const headerGradient =
    channel === 'bank'
      ? `linear-gradient(135deg, ${selectedBank.colorFrom}, ${selectedBank.colorTo})`
      : 'linear-gradient(135deg, var(--color-brand), var(--color-brand-strong))'

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 pb-28">
      {notice && (
        <p className="flex gap-2 rounded-[16px] bg-brand-50 px-4 py-3 text-md text-brand-900">
          <SparkleIcon
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-brand-strong"
            weight="duotone"
          />
          {notice}
        </p>
      )}
      {caseTitle && (
        <p className="rounded-[16px] bg-brand-50 px-4 py-3 text-md text-brand-900">
          Giao dịch gắn với hồ sơ <span className="font-semibold">{caseTitle}</span>. Trợ lý sẽ dùng
          những gì đã biết trong hồ sơ để xem giúp bạn.
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setStep('pick')}
          disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold whitespace-nowrap text-brand-strong shadow-card transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
        >
          <ArrowLeftIcon aria-hidden className="size-4" weight="bold" />
          Đổi người nhận
        </button>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-3 py-1 text-xs font-semibold whitespace-nowrap text-ai">
          Bảo mật bởi AI
          <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
        </span>
      </div>

      {/* Thẻ ngân hàng/ví có đầu màu + ô STK/SĐT + tên + dòng tra cứu tự động */}
      <div className="overflow-hidden rounded-[20px] bg-surface shadow-card">
        <div
          style={{ backgroundImage: headerGradient }}
          className="on-dark flex items-center gap-3 px-4 py-3 text-white"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/18 text-xs font-bold text-white ring-1 ring-white/30">
            {channel === 'bank' ? selectedBank.code : 'VÍ'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-white">
              {channel === 'bank' ? selectedBank.name : 'Ví khác (Ví demo)'}
            </p>
            <p className="text-xs text-white/85">
              {channel === 'bank' ? 'Chuyển nhanh ngân hàng demo' : 'Chuyển qua số điện thoại ví'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBankPickerOpen((open) => !open)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-white/18 px-3.5 text-xs font-semibold text-white transition-[background-color] duration-150 hover:bg-white/28"
          >
            Đổi
            <CaretDownIcon
              aria-hidden
              className={cn(
                'size-3.5 transition-transform duration-150',
                bankPickerOpen && 'rotate-180',
              )}
              weight="bold"
            />
          </button>
        </div>

        {bankPickerOpen && (
          <div className="flex flex-col gap-2 border-b border-hairline bg-ground/60 px-4 py-3">
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setChannel('wallet')
                  setBankPickerOpen(false)
                }}
                className={cn(
                  'min-h-11 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-[background-color] duration-150',
                  channel === 'wallet'
                    ? 'bg-brand text-white'
                    : 'bg-surface text-ink ring-1 ring-hairline hover:bg-brand-50',
                )}
              >
                Ví khác
              </button>
              {DEMO_BANKS.map((bank) => (
                <button
                  key={bank.bin}
                  type="button"
                  onClick={() => {
                    setChannel('bank')
                    setSelectedBank(bank)
                    setBankPickerOpen(false)
                  }}
                  className={cn(
                    'min-h-11 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-[background-color] duration-150',
                    channel === 'bank' && selectedBank.bin === bank.bin
                      ? 'bg-brand text-white'
                      : 'bg-surface text-ink ring-1 ring-hairline hover:bg-brand-50',
                  )}
                >
                  {bank.code} · {bank.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3.5 p-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tf-account" className={labelClasses}>
              {channel === 'wallet' ? 'Số điện thoại ví' : 'Số thẻ/tài khoản'}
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

          <div className="flex flex-col gap-1.5">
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

          {/* Dòng tra cứu tự động (debounce 400ms, gọi /api/lookup) */}
          {activeLookupQuery && (
            <div aria-live="polite">
              {lookupQuery.isFetching ? (
                <div className="rounded-xl bg-ground px-3.5 py-2.5 text-sm">
                  <span className="t-shimmer font-medium" data-text="Đang kiểm tra số tài khoản...">
                    Đang kiểm tra số tài khoản...
                  </span>
                </div>
              ) : lookupQuery.data ? (
                lookupQuery.data.seen_in_cases === 0 && lookupQuery.data.risk_level === 'safe' ? (
                  <p className="flex items-start gap-2 rounded-xl bg-safe-soft px-3.5 py-2.5 text-sm font-medium text-safe">
                    <ShieldCheckIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="fill" />
                    <span>✓ Chưa thấy trong hồ sơ nghi vấn nào · Bảo mật bởi AI</span>
                  </p>
                ) : (
                  <div
                    className={cn(
                      'flex items-center justify-between gap-2.5 rounded-[12px] px-3.5 py-2 text-sm font-semibold',
                      lookupQuery.data.risk_level === 'danger'
                        ? 'bg-danger-soft text-danger'
                        : 'bg-check-soft text-check',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <WarningIcon aria-hidden className="size-5 shrink-0" weight="fill" />
                      <span className="tabular-nums">
                        Có trong {lookupQuery.data.seen_in_cases} hồ sơ nghi vấn
                      </span>
                    </span>
                    <Link
                      to={`/lookup?q=${encodeURIComponent(activeLookupQuery)}`}
                      className="inline-flex min-h-11 shrink-0 items-center px-1 text-xs font-bold whitespace-nowrap underline underline-offset-4"
                    >
                      Chi tiết
                    </Link>
                  </div>
                )
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Thẻ số tiền chữ lớn + đọc số tiền thành chữ + chip gợi ý */}
      <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="tf-amount" className={labelClasses}>
            Số tiền
          </label>
          <span className="text-xs text-ink-muted tabular-nums">
            Số dư demo: {formatVnd(DEMO_BALANCE)}
          </span>
        </div>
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
            className={`${inputClasses} pr-10 text-2xl font-bold text-brand-900 tabular-nums`}
          />
          <span
            aria-hidden
            className="absolute top-1/2 right-4 -translate-y-1/2 text-lg font-semibold text-ink-muted"
          >
            đ
          </span>
        </div>

        <p className="text-sm font-medium text-brand-strong">{amountWords}</p>

        <div className="flex flex-wrap gap-2">
          {AMOUNT_CHIPS.map((preset) => {
            const active = amount === preset
            return (
              <button
                key={preset}
                type="button"
                disabled={busy}
                onClick={() => setAmountText(vnd.format(preset))}
                className={cn(
                  'min-h-11 rounded-full px-3.5 text-sm font-semibold tabular-nums transition-[background-color,color,scale] duration-150 active:scale-[0.96]',
                  active
                    ? 'bg-brand-100 text-brand-strong ring-1 ring-brand-300'
                    : 'bg-ground text-ink hover:bg-brand-50',
                )}
              >
                {vnd.format(preset)}
              </button>
            )
          })}
        </div>
      </div>

      {/* Thẻ lời nhắn đếm ký tự giới hạn 70 */}
      <div className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="tf-note" className={labelClasses}>
            Lời nhắn
          </label>
          <span className="text-xs text-ink-muted tabular-nums">
            {note.length}/{NOTE_MAX_LENGTH}
          </span>
        </div>
        <input
          id="tf-note"
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX_LENGTH))}
          maxLength={NOTE_MAX_LENGTH}
          placeholder={DEFAULT_TRANSFER_NOTE}
          disabled={busy}
          className={inputClasses}
        />
      </div>

      {problem ? (
        <p role="alert" className="rounded-[16px] bg-danger-soft px-4 py-3 text-md text-danger">
          {problem}
        </p>
      ) : (
        error != null && !busy && <InlineError error={error} onRetry={onRetry} />
      )}

      {/* Nút chính hồng đặc cố định ở đáy màn, trên safe-area */}
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-app border-t border-hairline bg-surface/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md">
        <Button type="submit" size="lg" block loading={busy}>
          {busy ? 'Đang kiểm tra' : 'Tiếp tục'}
        </Button>
      </div>
    </form>
  )
}
