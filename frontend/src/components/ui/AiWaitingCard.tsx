import { useEffect, useMemo, useRef, useState } from 'react'
import { SparkleIcon } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { scenarioKeys } from '../../api/queries'
import type { ScenariosResponse } from '../../api/types'
import {
  TIP_ROTATE_MS,
  extractScenarioTips,
  getActiveStepIndex,
  getLongWaitHint,
  type LongWaitHint,
  type WaitingStep,
} from '../../lib/aiWait'
import { cn } from '../../lib/cn'
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion'
import { Button } from './Button'
import { Skeleton } from './Skeleton'

type AiWaitingCardProps = {
  /** Tiêu đề ngắn (tối đa 6 từ) */
  title?: string
  /** Mô tả tối đa 1 dòng ở màn 360px */
  subtitle?: string
  steps: readonly WaitingStep[]
  longWaitHints?: readonly LongWaitHint[]
  showTips?: boolean
  onCancel?: () => void
  cancelLabel?: string
  className?: string
}

const SWAP_FALLBACK_MS = 150

function readCssMs(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))
  return Number.isFinite(value) ? value : fallback
}

/**
 * Thẻ chờ AI đọc và tổng hợp dữ liệu.
 * Hiển thị từng bước ước lượng theo thời gian chờ, mẹo ngắn luân phiên và nút hủy.
 */
export function AiWaitingCard({
  title = 'Trợ lý đang đọc',
  subtitle = 'Bạn giữ màn hình này nhé.',
  steps,
  longWaitHints = [],
  showTips = true,
  onCancel,
  cancelLabel = 'Hủy',
  className,
}: AiWaitingCardProps) {
  const qc = useQueryClient()
  const reducedMotion = usePrefersReducedMotion()
  const [elapsedSec, setElapsedSec] = useState(0)
  const [tipIndex, setTipIndex] = useState(0)
  const tipRef = useRef<HTMLParagraphElement>(null)

  const cachedScenarios = qc.getQueryData<ScenariosResponse>(scenarioKeys.all)
  const tips = useMemo(() => extractScenarioTips(cachedScenarios), [cachedScenarios])

  useEffect(() => {
    const startedAt = Date.now()
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000))
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!showTips || tips.length <= 1) return
    let swapTimer: number | undefined
    const intervalId = window.setInterval(() => {
      const el = tipRef.current
      if (reducedMotion || !el) {
        setTipIndex((i) => (i + 1) % tips.length)
        return
      }
      const dur = readCssMs('--text-swap-dur', SWAP_FALLBACK_MS)
      el.classList.add('is-exit')
      swapTimer = window.setTimeout(() => {
        setTipIndex((i) => (i + 1) % tips.length)
        el.classList.remove('is-exit')
        el.classList.add('is-enter-start')
        void el.offsetHeight
        el.classList.remove('is-enter-start')
      }, dur)
    }, TIP_ROTATE_MS)

    return () => {
      window.clearInterval(intervalId)
      if (swapTimer !== undefined) window.clearTimeout(swapTimer)
    }
  }, [showTips, tips.length, reducedMotion])

  const activeIndex = getActiveStepIndex(elapsedSec, steps)
  const visibleSteps = steps.slice(0, activeIndex + 1)
  const activeStep = steps[activeIndex]
  const longWaitHint = getLongWaitHint(elapsedSec, longWaitHints)
  const currentTip = tips[tipIndex % tips.length]

  return (
    <div
      className={cn(
        'flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-raised ring-1 ring-hairline',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] text-ai"
        >
          <SparkleIcon className="size-5" weight="fill" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-brand-900">{title}</h3>
          {subtitle && <p className="truncate text-sm text-ink-muted">{subtitle}</p>}
        </div>
      </div>

      <ol aria-label="Tiến trình trợ lý" className="flex flex-col gap-2.5">
        {visibleSteps.map((step, i) => {
          const done = i < activeIndex
          const current = i === activeIndex
          return (
            <li
              key={step.label}
              className={cn('t-think-enter flex items-center gap-3', current && 'font-semibold')}
            >
              {done ? (
                <span
                  aria-hidden
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-safe-soft text-safe"
                >
                  <span className="t-success-check" data-state="in">
                    <svg viewBox="0 0 24 24" fill="none" className="size-4">
                      <path
                        d="M5 12.5 L9.5 17 L19 7"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </span>
              ) : (
                <span
                  aria-hidden
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50"
                >
                  <span className="t-ai-pulse size-2.5 rounded-full bg-brand" />
                </span>
              )}

              {current ? (
                <span className="t-shimmer text-md font-semibold" data-text={step.label}>
                  {step.label}
                </span>
              ) : (
                <span className="text-md text-ink-muted">{step.label}</span>
              )}
            </li>
          )
        })}
      </ol>

      <div aria-hidden className="flex flex-col gap-2">
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-2 w-2/3" />
      </div>

      {longWaitHint && (
        <p className="t-think-enter rounded-[12px] bg-brand-50 px-3.5 py-2.5 text-sm font-medium text-brand-900">
          {longWaitHint}
        </p>
      )}

      {showTips && currentTip && (
        <div className="rounded-[12px] bg-ground px-3.5 py-3">
          <p className="text-xs font-semibold text-brand-strong">Mẹo phòng lừa đảo</p>
          <p ref={tipRef} className="t-text-swap mt-1 min-h-[3rem] text-sm leading-snug text-ink">
            {currentTip}
          </p>
        </div>
      )}

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {activeStep ? activeStep.label : title}
        {longWaitHint ? `. ${longWaitHint}` : ''}
      </div>

      {onCancel && (
        <Button
          type="button"
          variant="ghost"
          block
          onClick={onCancel}
          className="ring-1 ring-hairline hover:bg-ground"
        >
          {cancelLabel}
        </Button>
      )}
    </div>
  )
}
