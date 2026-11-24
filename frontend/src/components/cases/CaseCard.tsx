import { CaretRightIcon, PaperclipIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import type { CaseSummary } from '../../api/types'
import { CHANNEL_LABELS } from '../../lib/labels'
import { formatRelative } from '../../lib/format'
import { RiskBadge } from '../ui/RiskBadge'

export function CaseCard({ item }: { item: CaseSummary }) {
  const empty = item.evidence_count === 0

  return (
    <Link
      to={`/cases/${item.id}`}
      className="group flex flex-col gap-2 rounded-lg bg-surface p-4 shadow-card transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.98]"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-lg leading-snug font-semibold text-brand-900">{item.title}</span>
          <span className="text-md text-ink-muted">
            {CHANNEL_LABELS[item.channel]} · {formatRelative(item.updated_at)}
          </span>
        </div>
        <CaretRightIcon
          aria-hidden
          className="mt-1 size-5 shrink-0 text-ink-muted transition-[translate] duration-150 group-hover:translate-x-0.5"
          weight="bold"
        />
      </div>

      {empty ? (
        <p className="text-md text-ink-muted">Chưa có bằng chứng. Thêm ảnh chụp chat để AI đọc.</p>
      ) : (
        <>
          {item.scenario && (
            <p className="text-md">
              {item.scenario.name}
              {item.current_step && (
                <span className="text-ink-muted">
                  {' '}
                  · bước {item.current_step.index}/{item.current_step.total}
                </span>
              )}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={item.risk_level} />
            <span className="inline-flex items-center gap-1 text-md text-ink-muted">
              <PaperclipIcon aria-hidden className="size-4" />
              {item.evidence_count} bằng chứng
            </span>
          </div>
        </>
      )}

      {item.is_demo && (
        <span className="self-start rounded-full bg-brand-100 px-2.5 py-0.5 text-md font-medium text-brand-strong">
          Hồ sơ mẫu
        </span>
      )}
    </Link>
  )
}
