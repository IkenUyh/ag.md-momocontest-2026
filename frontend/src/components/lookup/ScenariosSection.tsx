import { useState } from 'react'
import {
  BriefcaseIcon,
  CaretRightIcon,
  GiftIcon,
  HeartBreakIcon,
  ShieldWarningIcon,
  ShoppingBagIcon,
  TrendUpIcon,
  UserSwitchIcon,
  WarningOctagonIcon,
} from '@phosphor-icons/react'
import { useScenarios } from '../../api/queries'
import { cn } from '../../lib/cn'
import { ButtonLink } from '../ui/Button'
import { ErrorState } from '../ui/ErrorState'
import { Skeleton } from '../ui/Skeleton'

const SCENARIO_ICONS: Record<string, typeof ShieldWarningIcon> = {
  'gia-danh-cong-an': ShieldWarningIcon,
  'dau-tu-sinh-loi': TrendUpIcon,
  'hoan-tien-don-hang-ao': ShoppingBagIcon,
  'muon-tien-nguoi-quen': UserSwitchIcon,
  'tinh-cam-qua-mang': HeartBreakIcon,
  'trung-thuong': GiftIcon,
  'viec-nhe-luong-cao': BriefcaseIcon,
}

export function ScenariosSection() {
  const { data, isPending, isError, error, refetch, isRefetching } = useScenarios()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const items = data?.items ?? []

  return (
    <section aria-labelledby="cac-chieu-lua-dao" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="cac-chieu-lua-dao" className="text-lg font-bold text-brand-900">
          Các chiêu lừa đảo
        </h2>
        {items.length > 0 && (
          <span className="shrink-0 text-xs font-medium text-ink-muted tabular-nums">
            {items.length} kịch bản
          </span>
        )}
      </div>

      {isPending ? (
        <div className="flex flex-col gap-2.5" aria-busy="true">
          <Skeleton className="h-24 w-full rounded-[18px]" />
          <Skeleton className="h-24 w-full rounded-[18px]" />
          <Skeleton className="h-24 w-full rounded-[18px]" />
        </div>
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : undefined}
          onRetry={() => refetch()}
          retrying={isRefetching}
        />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((scenario) => {
            const Icon = SCENARIO_ICONS[scenario.id] ?? WarningOctagonIcon
            const isOpen = expandedId === scenario.id

            return (
              <li
                key={scenario.id}
                className="overflow-hidden rounded-[18px] bg-surface shadow-card"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedId(isOpen ? null : scenario.id)}
                  className="flex w-full items-center gap-3 p-3.5 text-left transition-[background-color,scale] duration-150 hover:bg-brand-50/40 active:scale-[0.98]"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-brand-soft text-brand">
                    <Icon aria-hidden className="size-6" weight="duotone" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-ink">{scenario.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-md text-ink-muted">
                      {scenario.summary}
                    </p>
                  </div>
                  <CaretRightIcon
                    aria-hidden
                    className={cn(
                      'size-5 shrink-0 text-ink-muted transition-transform duration-200',
                      isOpen && 'rotate-90 text-brand',
                    )}
                    weight="bold"
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-hairline bg-ground/55 px-3.5 py-3">
                    <p className="text-xs font-semibold text-brand-strong">
                      Diễn biến thường gặp ({scenario.steps.length} bước)
                    </p>
                    <ol className="mt-2 flex flex-col gap-1.5 text-md text-ink">
                      {scenario.steps.map((step) => (
                        <li key={step.index} className="flex gap-2">
                          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand tabular-nums">
                            {step.index}
                          </span>
                          <span>{step.name}</span>
                        </li>
                      ))}
                    </ol>

                    {scenario.advice.length > 0 && (
                      <div className="mt-3 rounded-[12px] bg-surface p-3">
                        <p className="text-xs font-semibold text-ink">Nên làm gì</p>
                        <ul className="mt-1 flex flex-col gap-1 text-sm text-ink-muted">
                          {scenario.advice.map((tip, idx) => (
                            <li key={idx}>- {tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="mt-3">
                      <ButtonLink to="/cases?new=1" variant="secondary" block>
                        Kiểm tra đoạn chat theo kịch bản này
                      </ButtonLink>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
