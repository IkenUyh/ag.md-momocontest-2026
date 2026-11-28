import { useState } from 'react'
import { CameraIcon, CheckCircleIcon, PhoneCallIcon, WarningIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import type { TransferVerdict } from '../../api/types'
import { cn } from '../../lib/cn'
import { confidenceText } from '../../lib/labels'
import { AddEvidence } from '../cases/AddEvidence'
import { Button } from '../ui/Button'
import { RiskBadge } from '../ui/RiskBadge'
import { CallRelativeCard } from './CallRelativeCard'
import { VerdictShare } from './VerdictShare'

type Props = {
  verdict: TransferVerdict
  amount: number
  recipientName: string
  onCancel: () => void
  onProceed: () => void
}

const HEADLINE = {
  danger: 'Bạn nên dừng giao dịch này',
  check: 'Bạn nên kiểm tra lại trước khi chuyển',
  safe: 'Chưa thấy dấu hiệu lừa đảo',
}

/** Kết luận của trợ lý. Không chặn cứng: người dùng luôn được chọn hủy hoặc vẫn chuyển. */
export function VerdictPanel({ verdict, amount, recipientName, onCancel, onProceed }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [screenshotSent, setScreenshotSent] = useState(false)
  const risky = verdict.risk_level !== 'safe'

  return (
    <section aria-labelledby="ket-luan" className="flex flex-col gap-4">
      <div
        className={cn(
          'flex flex-col gap-3 rounded-xl p-4 shadow-raised',
          verdict.risk_level === 'danger'
            ? 'bg-[linear-gradient(160deg,var(--color-danger-soft),var(--color-surface)_70%)]'
            : 'bg-surface',
        )}
      >
        <RiskBadge level={verdict.risk_level} size="lg" className="self-start" />
        <h2 id="ket-luan" className="text-xl font-semibold text-brand-900">
          {HEADLINE[verdict.risk_level]}
        </h2>
        {verdict.scenario && (
          <p className="text-md text-ink-muted">
            {confidenceText(verdict.scenario)}:{' '}
            <span className="font-semibold text-ink">{verdict.scenario.name}</span>
          </p>
        )}
        <p className="whitespace-pre-line">{verdict.explanation}</p>
        {verdict.fallback && (
          <p className="text-md text-ink-muted">
            Trợ lý AI đang bận, kết luận này dùng luật dự phòng.
          </p>
        )}
        {verdict.seen_in_cases > 0 && (
          <div className="flex gap-2.5 rounded-lg bg-check-soft p-3 text-md text-check">
            <WarningIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="duotone" />
            <div className="flex flex-col gap-1">
              <p className="font-semibold">
                Số tài khoản này đã xuất hiện trong {verdict.seen_in_cases} hồ sơ nghi vấn khác do
                người dùng báo.
              </p>
              {verdict.seen_scenarios && verdict.seen_scenarios.length > 0 && (
                <ul className="flex flex-col gap-0.5 text-ink">
                  {verdict.seen_scenarios.map((s) => (
                    <li key={s.id ?? 'chua-ro'}>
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
        {risky && !verdict.isolation && (
          <p className="flex gap-2 rounded-lg bg-brand-50 p-3 text-md text-brand-900">
            <PhoneCallIcon
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-brand-strong"
              weight="duotone"
            />
            Trước khi quyết định, bạn gọi cho một người thân bạn tin để hỏi ý kiến.
          </p>
        )}
      </div>

      {verdict.isolation && <CallRelativeCard alert={verdict.isolation} />}

      <VerdictShare verdict={verdict} amount={amount} recipientName={recipientName} />

      <div className="flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-card">
        <p className="font-semibold">Bạn quyết định</p>
        {confirming ? (
          <>
            <p className="text-md text-danger">
              {verdict.isolation
                ? 'Bạn đã gọi người thân chưa? Họ dặn bạn giữ bí mật chính là để không ai kịp cản. Tiền đã chuyển cho kẻ gian rất khó lấy lại.'
                : 'Bạn chắc chắn muốn chuyển? Tiền đã chuyển cho kẻ gian rất khó lấy lại.'}
            </p>
            <Button variant="danger" block onClick={onProceed}>
              Tôi chắc chắn, chuyển tiền
            </Button>
            <Button variant="secondary" block onClick={onCancel}>
              Thôi, hủy giao dịch
            </Button>
          </>
        ) : risky ? (
          <>
            <Button block size="lg" onClick={onCancel}>
              Hủy giao dịch
            </Button>
            <Button variant="ghost" block onClick={() => setConfirming(true)}>
              Tôi vẫn muốn chuyển
            </Button>
          </>
        ) : (
          <>
            <Button block size="lg" onClick={onProceed}>
              Chuyển tiền
            </Button>
            <Button variant="ghost" block onClick={onCancel}>
              Hủy giao dịch
            </Button>
          </>
        )}
      </div>
      {verdict.request_screenshot && verdict.case_id && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-strong">
              <CameraIcon aria-hidden className="size-6" weight="duotone" />
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="text-lg font-semibold text-brand-900">Gửi ảnh chụp cuộc chat</h3>
              <p className="text-md text-ink-muted">
                Trợ lý đã mở một hồ sơ cho người nhận này. Bạn gửi ảnh chụp cuộc trò chuyện để AI
                xem kỹ hơn họ đang dùng chiêu gì.
              </p>
            </div>
          </div>
          {screenshotSent ? (
            <p className="flex items-center gap-2 rounded-lg bg-safe-soft px-4 py-3 font-medium text-safe">
              <CheckCircleIcon aria-hidden className="size-6 shrink-0" weight="fill" />
              Đã thêm vào hồ sơ.{' '}
              <Link to={`/cases/${verdict.case_id}`} className="underline underline-offset-4">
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
