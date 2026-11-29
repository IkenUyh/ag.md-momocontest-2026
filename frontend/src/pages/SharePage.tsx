import { HandHeartIcon, PhoneCallIcon, SparkleIcon } from '@phosphor-icons/react'
import { useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useShare } from '../api/queries'
import { FlaggedSentences } from '../components/cases/FlaggedSentences'
import { ScenarioProgress } from '../components/cases/ScenarioProgress'
import { DemoBanner } from '../components/ui/DemoMark'
import { ErrorState } from '../components/ui/ErrorState'
import { RiskBadge } from '../components/ui/RiskBadge'
import { SkeletonList } from '../components/ui/Skeleton'
import { formatDateTime } from '../lib/format'

const WHAT_YOU_CAN_DO = [
  'Gọi ngay cho người thân của bạn, hỏi chuyện nhẹ nhàng. Người bị lừa thường đang sợ và bị dặn giữ bí mật.',
  'Nhắc họ không chuyển thêm tiền, không đọc mã OTP và không cài ứng dụng theo link lạ.',
  'Nếu họ đã chuyển tiền, cùng họ gọi tổng đài ví hoặc ngân hàng và đến công an phường, xã để trình báo.',
]

/** Trang người thân mở từ link chia sẻ. Không có ảnh, số tài khoản hay số điện thoại. */
export default function SharePage() {
  const { token = '' } = useParams()
  const { data, isPending, isError, error } = useShare(token)

  if (isPending) {
    return (
      <div className="px-4 pt-4">
        <SkeletonList count={3} label="Đang tải tóm tắt" />
      </div>
    )
  }

  if (isError) {
    const expired = error instanceof ApiError && error.code === 'SHARE_EXPIRED'
    const missing = error instanceof ApiError && error.code === 'SHARE_NOT_FOUND'
    return (
      <div className="px-4 pt-6">
        <ErrorState
          title={expired ? 'Link đã hết hạn' : missing ? 'Không mở được link' : undefined}
          message={
            expired
              ? 'Link tóm tắt chỉ mở được trong 7 ngày. Bạn nhờ người thân tạo link mới nhé.'
              : error.message
          }
        />
      </div>
    )
  }

  const isDemo = Boolean(data.is_demo) || token.startsWith('demo-')

  return (
    <div className="flex flex-col gap-5 px-4 pt-2 pb-4">
      {isDemo && (
        <DemoBanner message="Link chia sẻ mẫu từ dữ liệu giả, không phải sự việc thật." />
      )}
      <div className="on-dark flex gap-3 rounded-[20px] bg-[linear-gradient(155deg,var(--color-hero-from)_0%,var(--color-hero-mid)_54%,var(--color-hero-to)_100%)] p-4 text-white shadow-raised">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/16 text-white">
          <HandHeartIcon aria-hidden className="size-6" weight="duotone" />
        </span>
        <p className="text-md text-white/95">
          Người thân của bạn vừa gặp một cuộc trò chuyện đáng ngờ và muốn bạn biết. Đây là tóm tắt
          do AI của Ví An Tâm lập từ hồ sơ của họ.
        </p>
      </div>

      <section
        aria-label="Tóm tắt"
        className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-raised"
      >
        <h2 className="text-xl font-bold text-brand-900">{data.title}</h2>
        <p className="text-md text-ink-muted tabular-nums">
          Hồ sơ mở lúc {formatDateTime(data.created_at)}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RiskBadge level={data.risk_level} size="lg" />
          <span className="inline-flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-1 text-xs font-semibold text-ai">
            Bảo mật bởi AI
            <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
          </span>
        </div>
      </section>

      <ScenarioProgress scenario={data.scenario} step={data.current_step} />
      <FlaggedSentences items={data.flagged_sentences} />

      <section
        aria-labelledby="ban-co-the-lam"
        className="flex flex-col gap-3 rounded-[20px] bg-[linear-gradient(135deg,var(--color-brand-50),var(--color-brand-100))] p-4 shadow-card ring-1 ring-brand-200/70"
      >
        <h2
          id="ban-co-the-lam"
          className="flex items-center gap-2 text-lg font-bold text-brand-900"
        >
          <PhoneCallIcon aria-hidden className="size-6 text-brand-strong" weight="duotone" />
          Bạn có thể giúp
        </h2>
        <ol className="flex flex-col gap-2">
          {[...data.advice, ...WHAT_YOU_CAN_DO].map((a, i) => (
            <li key={i} className="flex gap-3 text-md">
              <span
                aria-hidden
                className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-md font-semibold text-on-brand tabular-nums"
              >
                {i + 1}
              </span>
              <span>{a}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-center text-md text-ink-muted tabular-nums">
        Link hết hạn lúc {formatDateTime(data.expires_at)}.
      </p>
    </div>
  )
}
