import { LinkIcon, QuestionIcon } from '@phosphor-icons/react'
import type { LinkCheck, LinkVerdict, RiskLevel } from '../../api/types'
import { RiskBadge } from '../ui/RiskBadge'

const VERDICT: Record<Exclude<LinkVerdict, 'unknown'>, { level: RiskLevel; label: string }> = {
  safe: { level: 'safe', label: 'Link an toàn' },
  suspicious: { level: 'check', label: 'Link đáng ngờ' },
  dangerous: { level: 'danger', label: 'Link nguy hiểm' },
}

/** Kết quả kiểm tra từng đường link trong hồ sơ. */
export function LinkChecks({ items }: { items: LinkCheck[] }) {
  if (items.length === 0) return null

  return (
    <section aria-labelledby="kiem-tra-link" className="flex flex-col gap-3">
      <h2 id="kiem-tra-link" className="text-lg font-bold text-brand-900">
        Đường link trong hồ sơ
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((l, i) => (
          <li key={i} className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card">
            {l.verdict === 'unknown' ? (
              <span className="inline-flex min-h-8 items-center gap-1.5 self-start rounded-sm bg-ground px-2.5 text-md font-semibold text-ink-muted">
                <QuestionIcon aria-hidden className="size-5" weight="fill" />
                Chưa kiểm tra được
              </span>
            ) : (
              <RiskBadge
                level={VERDICT[l.verdict].level}
                label={VERDICT[l.verdict].label}
                className="self-start"
              />
            )}
            <p className="flex gap-2 rounded-[12px] bg-ground px-3 py-2 font-mono text-sm font-medium break-all">
              <LinkIcon
                aria-hidden
                className="mt-0.5 size-5 shrink-0 text-ink-muted"
                weight="bold"
              />
              {l.url}
            </p>
            <p className="text-md text-ink-muted">{l.reason}</p>
          </li>
        ))}
      </ul>
      <p className="text-md text-ink-muted">
        Đừng bấm vào link lạ. Bạn chỉ cần chép link vào hồ sơ để AI xem.
      </p>
    </section>
  )
}
