import { useState } from 'react'
import { CheckIcon, PhoneIcon } from '@phosphor-icons/react'
import type { GoldenHourStep } from '../../api/types'
import { cn } from '../../lib/cn'
import { CallButtons } from '../ui/CallButtons'
import { highlightBlanks } from './highlightBlanks'

/** Danh sách việc cần làm ngay theo thứ tự. Người dùng đánh dấu việc đã làm để biết còn việc gì. */
export function GoldenSteps({ steps }: { steps: GoldenHourStep[] }) {
  const [done, setDone] = useState<Set<number>>(new Set())
  const sorted = [...steps].sort((a, b) => a.order - b.order)
  const left = sorted.filter((s) => !done.has(s.order)).length

  function toggle(order: number) {
    setDone((d) => {
      const next = new Set(d)
      if (next.has(order)) next.delete(order)
      else next.add(order)
      return next
    })
  }

  return (
    <section aria-labelledby="viec-can-lam" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-2">
        <h2 id="viec-can-lam" className="text-lg font-bold text-brand-900">
          Làm ngay theo thứ tự
        </h2>
        <span aria-live="polite" className="text-md text-ink-muted tabular-nums">
          {left === 0 ? 'Đã xong hết' : `Còn ${left} việc`}
        </span>
      </div>
      <ol className="flex flex-col gap-3">
        {sorted.map((s, i) => {
          const isDone = done.has(s.order)
          return (
            <li
              key={s.order}
              className={cn(
                'flex gap-3 rounded-[20px] p-4 shadow-card transition-[background-color] duration-150',
                isDone ? 'bg-brand-50' : i === 0 ? 'bg-surface shadow-raised' : 'bg-surface',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-full text-lg font-semibold tabular-nums',
                  isDone ? 'bg-brand text-on-brand' : 'bg-danger text-on-danger',
                )}
              >
                {isDone ? <CheckIcon className="size-5" weight="bold" /> : i + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className={cn('font-semibold', isDone && 'text-ink-muted line-through')}>
                  {s.title}
                </p>
                <p className="text-md text-ink-muted">{highlightBlanks(s.detail)}</p>
                {s.contact && (
                  <p className="flex gap-1.5 text-md font-medium text-brand-900 tabular-nums">
                    <PhoneIcon
                      aria-hidden
                      className="mt-0.5 size-5 shrink-0 text-brand"
                      weight="duotone"
                    />
                    {s.contact}
                  </p>
                )}
                {s.contact && <CallButtons text={s.contact} />}
                <button
                  type="button"
                  onClick={() => toggle(s.order)}
                  aria-pressed={isDone}
                  className="mt-1 inline-flex min-h-11 items-center self-start rounded-full px-4 text-md font-semibold text-brand-strong shadow-[inset_0_0_0_1.5px_var(--color-brand-200)] transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
                >
                  {isDone ? 'Bỏ đánh dấu' : 'Tôi đã làm việc này'}
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
