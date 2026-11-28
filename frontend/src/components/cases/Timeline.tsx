import { CheckCircleIcon, WarningIcon } from '@phosphor-icons/react'
import type { Prediction, StepRef, TimelineItem } from '../../api/types'
import { cn } from '../../lib/cn'
import { formatDateTime, formatTimeAndDate } from '../../lib/format'

type Group = { step: number | null; items: { item: TimelineItem; idx: number }[] }

/** Gom các tin liền nhau cùng một bước kịch bản thành một nhóm. */
function groupBySteps(items: TimelineItem[]): Group[] {
  const groups: Group[] = []
  items.forEach((item, idx) => {
    const last = groups[groups.length - 1]
    if (last && last.step === item.step_index) last.items.push({ item, idx })
    else groups.push({ step: item.step_index, items: [{ item, idx }] })
  })
  return groups
}

/** Gắn mỗi dự đoán đã xác nhận vào đúng một tin nhắn đại diện của bằng chứng xác nhận. */
function mapConfirmedPredictions(
  items: TimelineItem[],
  predictions: Prediction[],
): { byItemIndex: Map<number, Prediction[]>; orphans: Prediction[] } {
  const byItemIndex = new Map<number, Prediction[]>()
  const orphans: Prediction[] = []

  for (const pred of predictions) {
    if (pred.status !== 'confirmed' || !pred.confirmed_by_evidence_id) continue
    let bestIdx = -1
    let bestStep = -2
    items.forEach((item, idx) => {
      if (item.evidence_id !== pred.confirmed_by_evidence_id) return
      const stepVal = item.step_index ?? -1
      if (stepVal > bestStep) {
        bestStep = stepVal
        bestIdx = idx
      }
    })
    if (bestIdx >= 0) {
      const list = byItemIndex.get(bestIdx) ?? []
      list.push(pred)
      byItemIndex.set(bestIdx, list)
    } else {
      orphans.push(pred)
    }
  }
  return { byItemIndex, orphans }
}

function PredictionConfirmedCard({ pred }: { pred: Prediction }) {
  const cleanText = pred.text.trim().replace(/[.]+$/, '')
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-check-soft p-3 ring-1 ring-check/20">
      <span className="inline-flex items-center gap-1.5 self-start rounded-sm bg-surface px-2.5 py-1 text-md font-semibold text-check">
        <CheckCircleIcon aria-hidden className="size-4 shrink-0" weight="fill" />
        Dự đoán đã đúng
      </span>
      <p className="text-md text-ink">
        Lúc {formatTimeAndDate(pred.created_at)} mình đã báo trước: {cleanText}. Tin nhắn này đúng
        là bước đó.
      </p>
    </div>
  )
}

/** Dòng thời gian cuộc trò chuyện AI dựng lại từ các bằng chứng, chia theo bước kịch bản. */
export function Timeline({
  items,
  currentStep,
  predictions = [],
}: {
  items: TimelineItem[]
  currentStep: StepRef | null
  predictions?: Prediction[]
}) {
  if (items.length === 0) return null
  const groups = groupBySteps(items)
  const { byItemIndex, orphans } = mapConfirmedPredictions(items, predictions)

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
              {g.items.map(({ item: m, idx }) => {
                const confirmedHere = byItemIndex.get(idx) ?? []
                return (
                  <li key={idx} className="flex flex-col gap-2">
                    <div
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
                          m.flagged &&
                            'bg-danger-soft shadow-[inset_0_0_0_1.5px_var(--color-danger)]',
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
                    </div>
                    {confirmedHere.map((pred, pi) => (
                      <PredictionConfirmedCard key={pi} pred={pred} />
                    ))}
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
        {orphans.map((pred, oi) => (
          <li key={`orphan-${oi}`}>
            <PredictionConfirmedCard pred={pred} />
          </li>
        ))}
      </ol>
    </section>
  )
}
