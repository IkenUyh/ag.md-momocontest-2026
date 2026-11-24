import { WarningIcon } from '@phosphor-icons/react'
import type { StepRef, TimelineItem } from '../../api/types'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/format'

type Group = { step: number | null; items: TimelineItem[] }

/** Gom các tin liền nhau cùng một bước kịch bản thành một nhóm. */
function groupBySteps(items: TimelineItem[]): Group[] {
  const groups: Group[] = []
  for (const it of items) {
    const last = groups[groups.length - 1]
    if (last && last.step === it.step_index) last.items.push(it)
    else groups.push({ step: it.step_index, items: [it] })
  }
  return groups
}

/** Dòng thời gian cuộc trò chuyện AI dựng lại từ các bằng chứng, chia theo bước kịch bản. */
export function Timeline({
  items,
  currentStep,
}: {
  items: TimelineItem[]
  currentStep: StepRef | null
}) {
  if (items.length === 0) return null
  const groups = groupBySteps(items)

  return (
    <section aria-labelledby="dong-thoi-gian" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id="dong-thoi-gian" className="text-lg font-semibold text-brand-900">
          Dòng thời gian
        </h2>
        <p className="text-md text-ink-muted">AI xếp lại tin nhắn theo các bước của kịch bản.</p>
      </div>

      <ol className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-card">
        {groups.map((g, gi) => (
          <li key={gi} className="flex flex-col gap-2">
            <p
              className={cn(
                'self-center rounded-full px-3 py-0.5 text-md font-medium',
                g.step !== null && currentStep?.index === g.step
                  ? 'bg-danger-soft text-danger'
                  : 'bg-ground text-ink-muted',
              )}
            >
              {g.step === null
                ? 'Chưa xếp được bước'
                : currentStep?.index === g.step
                  ? `Bước ${g.step}: đang ở đây`
                  : `Bước ${g.step}`}
            </p>
            <ul className="flex flex-col gap-2">
              {g.items.map((m, mi) => (
                <li
                  key={mi}
                  className={cn(
                    'flex max-w-[85%] flex-col gap-1',
                    m.sender === 'me' ? 'self-end items-end' : 'self-start',
                  )}
                >
                  <span className="sr-only">{m.sender === 'me' ? 'Bạn:' : 'Người lạ:'}</span>
                  <p
                    className={cn(
                      'rounded-2xl px-3.5 py-2.5 text-md',
                      m.sender === 'me' ? 'rounded-br-md bg-brand-100' : 'rounded-bl-md bg-ground',
                      m.flagged && 'bg-danger-soft shadow-[inset_0_0_0_1.5px_var(--color-danger)]',
                    )}
                  >
                    {m.text}
                  </p>
                  <span className="flex items-center gap-1 px-1 text-md text-ink-muted">
                    {m.flagged && (
                      <>
                        <WarningIcon aria-hidden className="size-4 text-danger" weight="fill" />
                        <span className="font-medium text-danger">Câu đáng ngờ</span>
                        {m.sent_at && ' · '}
                      </>
                    )}
                    {m.sent_at && formatDateTime(m.sent_at)}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  )
}
