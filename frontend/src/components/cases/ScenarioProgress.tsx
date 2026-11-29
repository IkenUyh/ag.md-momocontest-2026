import { ArrowBendDownRightIcon, MaskHappyIcon } from '@phosphor-icons/react'
import type { ScenarioRef, StepRef } from '../../api/types'
import { cn } from '../../lib/cn'
import { formatTimeAndDate } from '../../lib/format'
import { confidenceText } from '../../lib/labels'

/** Kịch bản lừa đảo AI nhận ra, bước hiện tại trên thanh tiến trình và bước kẻ gian có thể làm tiếp. */
export function ScenarioProgress({
  scenario,
  step,
  next = null,
  predictedAt = null,
}: {
  scenario: ScenarioRef | null
  step: StepRef | null
  next?: string | null
  predictedAt?: string | null
}) {
  if (!scenario) return null
  const showNext = Boolean(next && !(step && step.index >= step.total))

  return (
    <section
      aria-labelledby="kich-ban"
      className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-card"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-strong">
          <MaskHappyIcon aria-hidden className="size-6" weight="duotone" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 id="kich-ban" className="text-md text-ink-muted">
            Kịch bản AI nhận ra
          </h2>
          <p className="text-lg leading-snug font-bold text-brand-900">{scenario.name}</p>
          <p className="text-md text-ink-muted tabular-nums">{confidenceText(scenario)}</p>
        </div>
      </div>

      {step && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold text-brand-900 tabular-nums">
            Đang ở bước {step.index} trên {step.total}: {step.name}
          </p>
          <ol aria-hidden className="flex gap-1.5">
            {Array.from({ length: step.total }, (_, i) => (
              <li
                key={i}
                className={cn(
                  'h-2.5 flex-1 rounded-full',
                  i + 1 < step.index && 'bg-brand-400',
                  i + 1 === step.index && 'bg-danger',
                  i + 1 > step.index && 'bg-brand-100',
                )}
              />
            ))}
          </ol>
        </div>
      )}

      {showNext && (
        <div className="flex gap-3 rounded-[12px] bg-check-soft p-3.5">
          <ArrowBendDownRightIcon
            aria-hidden
            className="mt-0.5 size-6 shrink-0 text-check"
            weight="bold"
          />
          <div className="flex flex-col gap-0.5">
            <p className="font-semibold text-check">Bước tiếp theo kẻ gian có thể làm</p>
            {predictedAt && (
              <p className="text-md text-check tabular-nums">
                Báo lúc {formatTimeAndDate(predictedAt)}
              </p>
            )}
            <p className="text-md">{next}</p>
          </div>
        </div>
      )}
    </section>
  )
}
