import { useState, type FormEvent } from 'react'
import { CaretRightIcon, HeartbeatIcon } from '@phosphor-icons/react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCase, useCases, useReport } from '../api/queries'
import type { CaseSummary } from '../api/types'
import { ComplaintLetter } from '../components/help/ComplaintLetter'
import { EmergencyBasics } from '../components/help/EmergencyBasics'
import { GoldenSteps } from '../components/help/GoldenSteps'
import { SharePanel } from '../components/help/SharePanel'
import { Button, ButtonLink } from '../components/ui/Button'
import { DemoBadge, DemoBanner } from '../components/ui/DemoMark'
import { inputClasses, labelClasses } from '../components/ui/fieldClasses'
import { ErrorState } from '../components/ui/ErrorState'
import { RiskBadge } from '../components/ui/RiskBadge'
import { SkeletonList } from '../components/ui/Skeleton'
import { CHANNEL_LABELS } from '../lib/labels'

const vnd = new Intl.NumberFormat('vi-VN')

/** Chọn hồ sơ của người đã lừa mình. Hồ sơ rủi ro đứng trước. */
function CasePicker({ onPick }: { onPick: (id: string) => void }) {
  const { data, isPending, isError, error, refetch, isRefetching } = useCases()
  if (isPending) return <SkeletonList count={2} label="Đang tải hồ sơ" />
  if (isError) {
    return <ErrorState message={error.message} onRetry={() => refetch()} retrying={isRefetching} />
  }
  const order = { danger: 0, check: 1, safe: 2 }
  const items = [...(data?.items ?? [])]
    .filter((c) => c.evidence_count > 0 || c.scenario)
    .sort((a, b) => order[a.risk_level] - order[b.risk_level])

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
        <p className="text-ink-muted">
          Bạn chưa có hồ sơ nào có bằng chứng. Mở hồ sơ và thêm ảnh chụp tin nhắn của kẻ gian để AI
          soạn đơn tố giác giúp bạn.
        </p>
        <ButtonLink to="/cases" block>
          Mở hồ sơ
        </ButtonLink>
      </div>
    )
  }

  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((c: CaseSummary) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => onPick(c.id)}
            className="flex w-full items-center gap-3 rounded-[20px] bg-surface p-4 text-left shadow-card transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-bold text-brand-900">{c.title}</span>
              <span className="text-md text-ink-muted">
                {CHANNEL_LABELS[c.channel]}
                {c.scenario && ` · ${c.scenario.name}`}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <RiskBadge level={c.risk_level} />
                {c.is_demo && <DemoBadge />}
              </span>
            </span>
            <CaretRightIcon aria-hidden className="size-5 shrink-0 text-ink-muted" weight="bold" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Lập hướng dẫn giờ vàng, đơn tố giác và link cho người thân từ một hồ sơ. */
function CaseReport({ caseId, onChange }: { caseId: string; onChange: () => void }) {
  const c = useCase(caseId)
  const report = useReport(caseId)
  const [lost, setLost] = useState('')
  const [when, setWhen] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (report.isPending) return
    const amount = Number(lost.replace(/\D/g, ''))
    report.mutate({
      lost_amount: amount > 0 ? amount : undefined,
      // datetime-local không có múi giờ, người dùng ở Việt Nam nên gắn +07:00
      transferred_at: when ? `${when}:00+07:00` : undefined,
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3 rounded-[20px] bg-surface p-4 shadow-card">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-md text-ink-muted">Hồ sơ</span>
          <span className="font-bold text-brand-900">
            {c.data?.title ?? (c.isError ? 'Không tải được hồ sơ' : 'Đang tải...')}
          </span>
          {c.data && <RiskBadge level={c.data.risk_level} className="self-start" />}
        </div>
        <button
          type="button"
          onClick={onChange}
          className="min-h-11 shrink-0 rounded-full bg-brand-50 px-3.5 text-sm font-semibold text-brand-strong transition-[background-color,scale] duration-150 hover:bg-brand-100 active:scale-[0.96]"
        >
          Đổi hồ sơ
        </button>
      </div>

      {!report.data && (
        <form
          onSubmit={submit}
          className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-card"
        >
          <p className="text-md text-ink-muted">
            Điền thêm nếu bạn nhớ, để đơn tố giác đầy đủ hơn. Không nhớ thì bỏ trống.
          </p>
          <div className="flex flex-col gap-2">
            <label htmlFor="h-lost" className={labelClasses}>
              Số tiền đã chuyển
            </label>
            <div className="relative">
              <input
                id="h-lost"
                value={lost}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, '').slice(0, 12)
                  setLost(d ? vnd.format(Number(d)) : '')
                }}
                inputMode="numeric"
                placeholder="0"
                className={`${inputClasses} pr-10 tabular-nums`}
              />
              <span
                aria-hidden
                className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-muted"
              >
                đ
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="h-when" className={labelClasses}>
              Lúc chuyển tiền
            </label>
            <input
              id="h-when"
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className={inputClasses}
            />
          </div>
          {report.isError && (
            <p role="alert" className="rounded-[12px] bg-danger-soft px-4 py-3 text-md text-danger">
              {report.error.message}
            </p>
          )}
          {report.isPending ? (
            <div
              role="status"
              className="flex flex-col items-center gap-1 rounded-[12px] bg-brand-50 p-4 text-center"
            >
              <span
                className="t-shimmer text-lg font-semibold"
                data-text="Đang soạn hướng dẫn và đơn tố giác"
              >
                Đang soạn hướng dẫn và đơn tố giác
              </span>
              <span className="text-md text-ink-muted">Có thể mất đến 1 phút.</span>
            </div>
          ) : (
            <Button type="submit" size="lg" block>
              Lập hướng dẫn và đơn tố giác
            </Button>
          )}
        </form>
      )}

      {report.data && (
        <>
          <GoldenSteps steps={report.data.golden_hour_steps} />
          <ComplaintLetter
            text={report.data.complaint_text}
            fileName={`don-to-giac-${caseId}.txt`}
            fallback={report.data.fallback}
          />
        </>
      )}
      <SharePanel caseId={caseId} isDemo={c.data?.is_demo} />
    </div>
  )
}

/*
  Checkpoint 3: giờ vàng sau khi bị lừa.
  Sản phẩm không thu tiền, không hứa lấy lại tiền. Chỉ chỉ đường tới ví, ngân hàng, công an.
*/
export default function HelpPage() {
  const [params, setParams] = useSearchParams()
  const caseId = params.get('case')
  const selectedCase = useCase(caseId ?? '')

  return (
    <div className="flex flex-col gap-5 px-4 pt-2 pb-4">
      {caseId && selectedCase.data?.is_demo && (
        <DemoBanner message="Đang xem giờ vàng trên hồ sơ mẫu. Tên, số tài khoản và đơn tố giác đều từ dữ liệu giả." />
      )}
      <div className="on-dark flex gap-3 rounded-[20px] bg-[linear-gradient(155deg,var(--color-hero-from)_0%,var(--color-hero-mid)_54%,var(--color-hero-to)_100%)] p-4 text-white shadow-raised">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/16 text-white">
          <HeartbeatIcon aria-hidden className="size-6" weight="duotone" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-bold text-white">Bình tĩnh, bạn không có lỗi</p>
          <p className="text-md text-white/90">
            Làm theo từng bước, càng sớm càng tốt. Ví An Tâm không thu tiền và không lấy lại tiền
            giúp bạn, chỉ chỉ đường tới đúng nơi: ví, ngân hàng và công an.
          </p>
        </div>
      </div>

      {!caseId && <EmergencyBasics />}

      <section aria-labelledby="tu-ho-so" className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="tu-ho-so" className="text-lg font-bold text-brand-900">
            {caseId ? 'Hướng dẫn từ hồ sơ của bạn' : 'Bạn bị lừa trong vụ nào?'}
          </h2>
          {!caseId && (
            <p className="text-md text-ink-muted">
              Chọn hồ sơ của người đã lừa bạn. AI sẽ soạn danh sách việc cần làm và đơn tố giác từ
              những gì có trong hồ sơ.
            </p>
          )}
        </div>
        {caseId ? (
          <CaseReport
            key={caseId}
            caseId={caseId}
            onChange={() => setParams({}, { replace: true })}
          />
        ) : (
          <CasePicker onPick={(id) => setParams({ case: id })} />
        )}
      </section>

      {!caseId && (
        <p className="text-center text-md text-ink-muted">
          Chưa có hồ sơ?{' '}
          <Link
            to="/cases"
            className="inline-flex min-h-12 items-center font-semibold text-brand-strong underline underline-offset-4"
          >
            Mở hồ sơ mới
          </Link>
        </p>
      )}
    </div>
  )
}
