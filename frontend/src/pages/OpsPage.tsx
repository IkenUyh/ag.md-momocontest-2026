import { useState } from 'react'
import { CheckCircleIcon, ClockIcon, EyeSlashIcon } from '@phosphor-icons/react'
import { useOpsCases } from '../api/queries'
import type { OpsCase } from '../api/types'
import { EmptyState } from '../components/ui/EmptyState'
import { DemoBadge } from '../components/ui/DemoMark'
import { ErrorState } from '../components/ui/ErrorState'
import { RiskBadge } from '../components/ui/RiskBadge'
import { SkeletonList } from '../components/ui/Skeleton'
import { cn } from '../lib/cn'
import { formatRelative, formatVnd } from '../lib/format'
import { CHANNEL_LABELS } from '../lib/labels'

type Filter = 'all' | 'danger' | 'check' | 'unreported'

const FILTERS: { id: Filter; label: string; test: (c: OpsCase) => boolean }[] = [
  { id: 'all', label: 'Tất cả', test: () => true },
  { id: 'danger', label: 'Nguy hiểm', test: (c) => c.risk_level === 'danger' },
  { id: 'check', label: 'Cần kiểm tra', test: (c) => c.risk_level === 'check' },
  { id: 'unreported', label: 'Chưa báo cáo', test: (c) => !c.reported },
]

function Chips({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <span className="text-md text-ink-muted">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((x) => (
          <span key={x} className="rounded-sm bg-ground px-2 py-0.5 font-mono text-md break-all">
            {x}
          </span>
        ))}
      </div>
    </div>
  )
}

function OpsCard({ c }: { c: OpsCase }) {
  const isDemo = Boolean(c.is_demo) || c.id.startsWith('demo-') || c.id.startsWith('ops-mau-')
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        {isDemo && <DemoBadge />}
        <RiskBadge level={c.risk_level} />
        {c.reported ? (
          <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-safe-soft px-2.5 text-md font-semibold text-safe">
            <CheckCircleIcon aria-hidden className="size-5" weight="fill" />
            Đã báo cáo
          </span>
        ) : (
          <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-ground px-2.5 text-md font-semibold text-ink-muted">
            <ClockIcon aria-hidden className="size-5" weight="fill" />
            Chưa báo cáo
          </span>
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="font-semibold text-brand-900">
          {c.scenario?.name ?? 'Chưa nhận ra kịch bản'}
        </p>
        <p className="text-md text-ink-muted">
          {c.current_step && `Bước ${c.current_step.index}/${c.current_step.total} · `}
          {CHANNEL_LABELS[c.channel]} · {c.evidence_count} bằng chứng · cập nhật{' '}
          {formatRelative(c.updated_at)}
        </p>
      </div>
      {c.max_amount !== null && (
        <p className="text-md">
          Số tiền lớn nhất nhắc tới:{' '}
          <span className="font-semibold tabular-nums">{formatVnd(c.max_amount)}</span>
        </p>
      )}
      <p className="text-md">
        Xuất hiện trong{' '}
        <span
          className={cn(
            'font-semibold tabular-nums',
            c.seen_in_cases >= 2 ? 'text-check' : 'text-ink',
          )}
        >
          {c.seen_in_cases}
        </span>{' '}
        hồ sơ
      </p>
      <Chips label="Tài khoản nhận" items={c.masked_accounts} />
      <Chips label="Số điện thoại" items={c.masked_phones} />
      <Chips label="Tên miền link" items={c.link_domains} />
      <p className="text-md text-ink-muted">
        Mã hồ sơ: <span className="font-mono">{c.id}</span>
      </p>
    </li>
  )
}

/** Trang cho đội vận hành chống gian lận. Công khai, chỉ có dữ liệu đã che. */
export default function OpsPage() {
  const { data, isPending, isError, error, refetch, isRefetching } = useOpsCases()
  const [filter, setFilter] = useState<Filter>('all')
  const items = data?.items ?? []
  const active = FILTERS.find((f) => f.id === filter)!
  const shown = items.filter(active.test)

  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-4">
      <p className="flex gap-2 rounded-lg bg-brand-50 p-3 text-md text-brand-900">
        <EyeSlashIcon
          aria-hidden
          className="mt-0.5 size-5 shrink-0 text-brand-strong"
          weight="duotone"
        />
        Dữ liệu đã che: tài khoản chỉ giữ 4 số cuối, số điện thoại giữ 4 số đầu và 3 số cuối, link
        chỉ giữ tên miền. Không có tiêu đề hồ sơ, tin nhắn hay ảnh.
      </p>

      <div role="group" aria-label="Lọc hồ sơ" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const n = items.filter(f.test).length
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-md font-medium transition-[background-color,color] duration-150',
                filter === f.id
                  ? 'bg-brand-strong text-on-brand'
                  : 'bg-surface text-ink shadow-[inset_0_0_0_1.5px_var(--color-hairline)] hover:bg-brand-50',
              )}
            >
              {f.label}
              {data && <span className="tabular-nums opacity-80">{n}</span>}
            </button>
          )
        })}
      </div>

      {isPending ? (
        <SkeletonList count={3} label="Đang tải hồ sơ" />
      ) : isError ? (
        <ErrorState message={error.message} onRetry={() => refetch()} retrying={isRefetching} />
      ) : shown.length === 0 ? (
        <EmptyState title="Không có hồ sơ nào" description="Thử chọn bộ lọc khác." />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((c) => (
            <OpsCard key={c.id} c={c} />
          ))}
        </ul>
      )}
    </div>
  )
}
