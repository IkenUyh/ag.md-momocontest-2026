import { PhoneCallIcon } from '@phosphor-icons/react'
import { useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useShare } from '../api/queries'
import { FlaggedSentences } from '../components/cases/FlaggedSentences'
import { ScenarioProgress } from '../components/cases/ScenarioProgress'
import { HERO_OVERLAP, HeroText, HeroTitle, PageHero } from '../components/layout/PageHero'
import { DemoBanner } from '../components/ui/DemoMark'
import { ErrorState } from '../components/ui/ErrorState'
import { RiskBadge } from '../components/ui/RiskBadge'
import { SkeletonList } from '../components/ui/Skeleton'
import { APP_NAME } from '../config'
import { formatDateTime } from '../lib/format'

const WHAT_YOU_CAN_DO = [
  'Gọi ngay cho người thân của bạn, hỏi chuyện nhẹ nhàng. Người bị lừa thường đang sợ và bị dặn giữ bí mật.',
  'Nhắc họ không chuyển thêm tiền, không đọc mã OTP và không cài ứng dụng theo link lạ.',
  'Nếu họ đã chuyển tiền, cùng họ gọi tổng đài ví hoặc ngân hàng và đến công an phường, xã để trình báo.',
]

function ShareHero() {
  return (
    <PageHero labelledBy="share-hero-title">
      <HeroTitle id="share-hero-title">Người thân cần bạn xem giúp</HeroTitle>
      <HeroText>Họ vừa gặp chuyện đáng ngờ.</HeroText>
    </PageHero>
  )
}

/** Trang người thân mở từ link chia sẻ. Không có ảnh, số tài khoản hay số điện thoại. */
export default function SharePage() {
  const { token = '' } = useParams()
  const { data, isPending, isError, error } = useShare(token)

  if (isPending) {
    return (
      <div className="flex flex-col">
        <ShareHero />
        <div className={`${HERO_OVERLAP} px-4`}>
          <SkeletonList count={3} label="Đang tải tóm tắt" />
        </div>
      </div>
    )
  }

  if (isError) {
    const expired = error instanceof ApiError && error.code === 'SHARE_EXPIRED'
    const missing = error instanceof ApiError && error.code === 'SHARE_NOT_FOUND'
    return (
      <div className="flex flex-col">
        <ShareHero />
        <div className={`${HERO_OVERLAP} px-4`}>
          <ErrorState
            title={expired ? 'Link đã hết hạn' : missing ? 'Không mở được link' : undefined}
            message={
              expired
                ? 'Link tóm tắt chỉ mở được trong 7 ngày. Bạn nhờ người thân tạo link mới nhé.'
                : error.message
            }
          />
        </div>
      </div>
    )
  }

  const isDemo = Boolean(data.is_demo) || token.startsWith('demo-')

  return (
    <div className="flex flex-col pb-4">
      <ShareHero />
      <div className={`${HERO_OVERLAP} flex flex-col gap-5 px-4`}>
        <section
          aria-label="Tóm tắt"
          className="flex flex-col gap-3 rounded-[24px] bg-surface p-4 shadow-raised"
        >
          <h2 className="text-xl font-bold text-brand-900">{data.title}</h2>
          <p className="text-md text-ink-muted tabular-nums">
            Hồ sơ mở lúc {formatDateTime(data.created_at)}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <RiskBadge level={data.risk_level} size="lg" />
          </div>
          <p className="text-md text-ink-muted">Tóm tắt do {APP_NAME} lập từ hồ sơ của họ.</p>
        </section>

        {isDemo && (
          <DemoBanner message="Link chia sẻ mẫu từ dữ liệu giả, không phải sự việc thật." />
        )}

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
    </div>
  )
}
