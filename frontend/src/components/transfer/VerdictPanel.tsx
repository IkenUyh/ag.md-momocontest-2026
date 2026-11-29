import { useEffect, useState } from 'react'
import {
  CameraIcon,
  CaretRightIcon,
  CheckCircleIcon,
  FlagIcon,
  HourglassMediumIcon,
  SparkleIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import type { TransferVerdict } from '../../api/types'
import { cn } from '../../lib/cn'
import { confidenceText } from '../../lib/labels'
import { AddEvidence } from '../cases/AddEvidence'
import { Button } from '../ui/Button'
import { InlineError } from '../ui/InlineError'
import { RiskBadge } from '../ui/RiskBadge'
import { CallRelativeCard } from './CallRelativeCard'
import { VerdictShare } from './VerdictShare'

type Props = {
  verdict: TransferVerdict
  amount: number
  recipientName: string
  /** Đang lưu quyết định để hiện trong lịch sử giao dịch */
  busy?: boolean
  /** Lỗi khi lưu quyết định, ví dụ không đặt được giờ chuyển chậm */
  error?: unknown
  onCancel: () => void
  onProceed: () => void
  /** Chuyển chậm: tiền chờ một khoảng rồi mới đi, hủy được trong lúc chờ */
  onDelay: () => void
}

const HEADLINE = {
  danger: 'Bạn nên dừng giao dịch này',
  check: 'Bạn nên kiểm tra lại trước khi chuyển',
  safe: 'Chưa thấy dấu hiệu lừa đảo',
}

/** Kết luận của trợ lý. Không chặn cứng: người dùng luôn được chọn hủy hoặc vẫn chuyển. */
export function VerdictPanel({
  verdict,
  amount,
  recipientName,
  busy = false,
  error,
  onCancel,
  onProceed,
  onDelay,
}: Props) {
  const [confirming, setConfirming] = useState(false)
  const [screenshotSent, setScreenshotSent] = useState(false)
  const [shown, setShown] = useState(false)
  const risky = verdict.risk_level !== 'safe'
  const reportHref = verdict.case_id ? `/help?case=${encodeURIComponent(verdict.case_id)}` : '/help'

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <section aria-labelledby="ket-luan" className="flex flex-col gap-4">
      <div
        data-open={shown ? 'true' : 'false'}
        className={cn(
          't-panel-slide t-stagger flex flex-col gap-3 rounded-[20px] p-4 shadow-raised',
          shown && 'is-shown',
          verdict.risk_level === 'danger'
            ? 'bg-[linear-gradient(160deg,var(--color-danger-soft),var(--color-surface)_68%)]'
            : verdict.risk_level === 'check'
              ? 'bg-[linear-gradient(160deg,var(--color-check-soft),var(--color-surface)_68%)]'
              : 'bg-surface',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RiskBadge level={verdict.risk_level} size="lg" />
          <span className="inline-flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-1 text-xs font-semibold text-ai">
            Bảo mật bởi AI
            <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
          </span>
        </div>

        <h2
          id="ket-luan"
          className="t-stagger-line t-stagger-line--1 text-xl font-bold text-brand-900"
        >
          {HEADLINE[verdict.risk_level]}
        </h2>

        {verdict.scenario && (
          <p className="text-md text-ink-muted">
            {confidenceText(verdict.scenario)}:{' '}
            <span className="font-semibold text-ink">{verdict.scenario.name}</span>
          </p>
        )}

        <p className="t-stagger-line t-stagger-line--2 whitespace-pre-line">
          {verdict.explanation}
        </p>

        {verdict.fallback && (
          <p className="text-md text-ink-muted">
            Trợ lý AI đang bận, kết luận này dùng luật dự phòng.
          </p>
        )}

        {verdict.seen_in_cases > 0 && (
          <div className="flex gap-2.5 rounded-[12px] bg-check-soft p-3.5 text-md text-check">
            <WarningIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="duotone" />
            <div className="flex flex-col gap-1">
              <p className="font-semibold tabular-nums">
                Số tài khoản này đã xuất hiện trong {verdict.seen_in_cases} hồ sơ nghi vấn khác do
                người dùng báo.
              </p>
              {verdict.seen_scenarios && verdict.seen_scenarios.length > 0 && (
                <ul className="flex flex-col gap-0.5 text-ink">
                  {verdict.seen_scenarios.map((s) => (
                    <li key={s.id ?? 'chua-ro'} className="tabular-nums">
                      <span className="font-semibold tabular-nums">{s.count}</span> hồ sơ {s.name}
                      {s.furthest_step &&
                        `, xa nhất tới bước ${s.furthest_step.index}/${s.furthest_step.total}: ${s.furthest_step.name}`}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-ink">
                Đây là thông tin do người dùng báo, chưa phải kết luận chính thức từ ngân hàng hay
                cơ quan chức năng.
              </p>
            </div>
          </div>
        )}
      </div>

      {verdict.isolation && <CallRelativeCard alert={verdict.isolation} />}

      {/* Chỉ nhờ người thân xem khi giao dịch đáng ngờ, kết luận an toàn thì màn hình gọn hơn */}
      {risky && <VerdictShare verdict={verdict} amount={amount} recipientName={recipientName} />}

      <div className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card">
        <p className="font-bold text-brand-900">Bạn quyết định</p>
        {error != null && <InlineError error={error} />}
        {confirming ? (
          <>
            <p className="text-md text-danger">
              {verdict.isolation
                ? 'Bạn đã gọi người thân chưa? Họ dặn bạn giữ bí mật chính là để không ai kịp cản. Tiền đã chuyển cho kẻ gian rất khó lấy lại.'
                : 'Bạn chắc chắn muốn chuyển? Tiền đã chuyển cho kẻ gian rất khó lấy lại.'}
            </p>
            <Button block size="lg" disabled={busy} onClick={onDelay}>
              <HourglassMediumIcon aria-hidden className="size-5" weight="fill" />
              Chuyển chậm 15 phút
            </Button>
            <p className="-mt-1 text-center text-md text-ink-muted">
              Tiền chờ 15 phút rồi mới đi. Trong lúc chờ bạn hủy được bất cứ lúc nào.
            </p>
            <Button variant="danger" block disabled={busy} onClick={onProceed}>
              Chuyển ngay
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={onCancel}>
              Thôi, hủy giao dịch
            </Button>
          </>
        ) : risky ? (
          <>
            <Button block size="lg" disabled={busy} onClick={onCancel}>
              Hủy giao dịch
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={() => setConfirming(true)}>
              Tôi vẫn muốn chuyển
            </Button>
          </>
        ) : (
          <>
            <Button block size="lg" disabled={busy} onClick={onProceed}>
              Chuyển tiền
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={onCancel}>
              Hủy giao dịch
            </Button>
          </>
        )}

        {risky && (
          <Link
            to={reportHref}
            className="mt-1 flex min-h-12 items-center justify-between gap-2 rounded-[12px] bg-ground px-3.5 py-2.5 text-md font-medium text-ink-muted ring-1 ring-hairline transition-[background-color,color,scale] duration-150 hover:bg-hairline/70 hover:text-ink active:scale-[0.98]"
          >
            <span className="flex items-center gap-2">
              <FlagIcon aria-hidden className="size-4.5 shrink-0" weight="duotone" />
              <span>Báo cáo số tài khoản này</span>
            </span>
            <CaretRightIcon aria-hidden className="size-4 shrink-0" weight="bold" />
          </Link>
        )}
      </div>

      {verdict.request_screenshot && verdict.case_id && (
        <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-strong">
              <CameraIcon aria-hidden className="size-6" weight="duotone" />
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="text-lg font-bold text-brand-900">Gửi ảnh chụp cuộc chat</h3>
              <p className="text-md text-ink-muted">
                Đã mở hồ sơ cho người nhận này. Gửi ảnh để xem họ dùng chiêu gì.
              </p>
            </div>
          </div>
          {screenshotSent ? (
            <p className="flex flex-wrap items-center gap-2 rounded-[12px] bg-safe-soft px-4 py-3 font-medium text-safe">
              <CheckCircleIcon aria-hidden className="size-6 shrink-0" weight="fill" />
              <span>Đã thêm vào hồ sơ.</span>
              <Link
                to={`/cases/${verdict.case_id}`}
                className="inline-flex min-h-11 items-center underline underline-offset-4"
              >
                Xem phân tích
              </Link>
            </p>
          ) : (
            <AddEvidence caseId={verdict.case_id} onAdded={() => setScreenshotSent(true)} />
          )}
        </div>
      )}
    </section>
  )
}
