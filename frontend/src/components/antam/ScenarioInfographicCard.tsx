import type { CSSProperties } from 'react'
import { CaretRightIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import type { ScenarioInfo } from '../../api/types'
import { cn } from '../../lib/cn'
import { ScenarioIcon } from './ScenarioIcon'

export type ScenarioCaseMatch = {
  caseId: string
  caseTitle: string
  stepIndex: number
  stepTotal: number
  isDemo: boolean
}

type Props = {
  scenario: ScenarioInfo
  match?: ScenarioCaseMatch
}

/** Thẻ infographic cuộn ngang cho từng kịch bản lừa đảo, đánh dấu bước nếu trùng hồ sơ trên thiết bị. */
export function ScenarioInfographicCard({ scenario, match }: Props) {
  return (
    <article
      className={cn(
        'flex w-[288px] flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card',
        match && 'ring-2 ring-brand/45',
      )}
    >
      {match && (
        <div
          className={cn(
            'inline-flex items-center self-start rounded-full px-2.5 py-1 text-xs font-bold tabular-nums',
            match.isDemo
              ? 'bg-brand-soft text-brand-strong ring-1 ring-brand-300'
              : 'bg-brand text-on-brand',
          )}
        >
          {match.isDemo
            ? `Hồ sơ mẫu đang ở bước ${match.stepIndex}`
            : `Hồ sơ của bạn đang ở bước ${match.stepIndex}`}
        </div>
      )}

      <Link
        to={`/an-tam/kich-ban/${scenario.id}`}
        className="flex flex-1 flex-col gap-3 rounded-[12px] text-left focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <div className="flex items-start gap-3">
          <span
            style={{ '--icon-soft': 'var(--color-brand-100)' } as CSSProperties}
            className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand"
          >
            <ScenarioIcon id={scenario.id} className="size-7" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="text-lg leading-snug font-bold text-brand-900">{scenario.name}</h3>
            <p className="line-clamp-2 text-xs leading-snug text-ink-muted">{scenario.summary}</p>
          </div>
        </div>

        <ol className="flex flex-col gap-2">
          {scenario.steps.map((step) => {
            const isCurrent = match?.stepIndex === step.index
            const firstSign = step.signs[0]
            return (
              <li
                key={step.index}
                className={cn(
                  'flex items-start gap-2.5 rounded-[12px] px-2 py-1.5',
                  isCurrent ? 'bg-brand-50 ring-1 ring-brand-300' : 'bg-ground/60',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums',
                    isCurrent
                      ? 'bg-brand text-on-brand'
                      : 'bg-surface text-brand-strong ring-1 ring-hairline',
                  )}
                >
                  {step.index}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p
                      className={cn(
                        'text-xs leading-snug font-semibold',
                        isCurrent ? 'text-brand-900' : 'text-ink',
                      )}
                    >
                      {step.name}
                    </p>
                    {isCurrent && (
                      <span className="shrink-0 text-xs font-bold text-brand-strong">Hiện tại</span>
                    )}
                  </div>
                  {firstSign && (
                    <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-ink-muted">
                      {firstSign}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </Link>

      <Link
        to="/cases?new=1"
        className="mt-auto flex min-h-11 items-center justify-between gap-2 rounded-[12px] bg-ground px-3.5 text-sm font-semibold text-ink transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.98]"
      >
        <span>Gửi ảnh chat kiểm tra</span>
        <CaretRightIcon aria-hidden className="size-4 shrink-0 text-ink-muted" weight="bold" />
      </Link>
    </article>
  )
}
