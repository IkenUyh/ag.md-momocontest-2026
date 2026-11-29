import { QuotesIcon, WarningIcon } from '@phosphor-icons/react'
import type { FlaggedSentence } from '../../api/types'

/** Các câu đáng ngờ AI trích ra, kèm tên chiêu thao túng và lời giải thích. */
export function FlaggedSentences({ items }: { items: FlaggedSentence[] }) {
  if (items.length === 0) return null

  return (
    <section aria-labelledby="cau-dang-ngo" className="flex flex-col gap-3">
      <h2 id="cau-dang-ngo" className="text-lg font-bold text-brand-900 tabular-nums">
        Câu đáng ngờ ({items.length})
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((f, i) => (
          <li key={i} className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-danger-soft px-3 py-1 text-sm font-semibold text-danger">
              <WarningIcon aria-hidden className="size-4.5" weight="fill" />
              {f.tactic}
            </span>
            <blockquote className="flex gap-2 rounded-[12px] bg-ground p-3.5">
              <QuotesIcon aria-hidden className="size-5 shrink-0 text-ink-muted" weight="fill" />
              <p className="font-medium">{f.quote}</p>
            </blockquote>
            <p className="text-md text-ink-muted">{f.explanation}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
