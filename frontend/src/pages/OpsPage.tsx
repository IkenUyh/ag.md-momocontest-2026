import { useState } from 'react'
import {
  CheckCircleIcon,
  CircleNotchIcon,
  ClockIcon,
  EyeSlashIcon,
  GraphIcon,
  PulseIcon,
  ShieldWarningIcon,
  XIcon,
} from '@phosphor-icons/react'
import { useOpsCases, useOpsClusters, useOpsMetrics, useReviewOpsCluster } from '../api/queries'
import type { ClusterReviewStatus, OpsCase, OpsCluster } from '../api/types'
import { HERO_OVERLAP, HeroChip, HeroText, PageHero } from '../components/layout/PageHero'
import { MoreText } from '../components/ui/MoreText'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { DemoBadge } from '../components/ui/DemoMark'
import { ErrorState } from '../components/ui/ErrorState'
import { InlineError } from '../components/ui/InlineError'
import { RiskBadge } from '../components/ui/RiskBadge'
import { Skeleton, SkeletonList } from '../components/ui/Skeleton'
import { cn } from '../lib/cn'
import {
  formatDateTime,
  formatLatencySeconds,
  formatPercent,
  formatRelative,
  formatVnd,
} from '../lib/format'
import { CHANNEL_LABELS } from '../lib/labels'

type Filter = 'all' | 'danger' | 'check' | 'unreported'

const FILTERS: { id: Filter; label: string; test: (c: OpsCase) => boolean }[] = [
  { id: 'all', label: 'Tất cả', test: () => true },
  { id: 'danger', label: 'Nguy hiểm', test: (c) => c.risk_level === 'danger' },
  { id: 'check', label: 'Cần kiểm tra', test: (c) => c.risk_level === 'check' },
  { id: 'unreported', label: 'Chưa báo cáo', test: (c) => !c.reported && !isDemoCase(c) },
]

function Chips({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <span className="text-md text-ink-muted">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((x) => (
          <span
            key={x}
            className="rounded-[8px] bg-ground px-2.5 py-1 font-mono text-sm break-all tabular-nums"
          >
            {x}
          </span>
        ))}
      </div>
    </div>
  )
}

type ReviewButtonKind = 'confirmed_scam' | 'false_positive'

function ReviewStatusBadge({ status }: { status: ClusterReviewStatus }) {
  if (status === 'confirmed_scam') {
    return (
      <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-danger-soft px-2.5 text-md font-semibold text-danger">
        <ShieldWarningIcon aria-hidden className="size-5 shrink-0" weight="fill" />
        Đã xác nhận đường dây
      </span>
    )
  }
  if (status === 'false_positive') {
    return (
      <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-safe-soft px-2.5 text-md font-semibold text-safe">
        <CheckCircleIcon aria-hidden className="size-5 shrink-0" weight="fill" />
        Báo động giả
      </span>
    )
  }
  return (
    <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-ground px-2.5 text-md font-semibold text-ink-muted">
      <ClockIcon aria-hidden className="size-5 shrink-0" weight="fill" />
      Chưa rà soát
    </span>
  )
}

function ClusterCard({
  cluster,
  active,
  pendingButton,
  reviewError,
  onReview,
  onToggle,
}: {
  cluster: OpsCluster
  active: boolean
  pendingButton: ReviewButtonKind | null
  reviewError: unknown
  onReview: (status: ClusterReviewStatus, button: ReviewButtonKind) => void
  onToggle: () => void
}) {
  const reviewStatus: ClusterReviewStatus = cluster.review_status ?? 'unreviewed'
  const isConfirmed = reviewStatus === 'confirmed_scam'
  const isFalsePositive = reviewStatus === 'false_positive'
  const disabled = cluster.is_demo || pendingButton !== null

  return (
    <li
      className={cn(
        'flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card',
        active && 'shadow-[inset_0_0_0_2px_var(--color-brand),var(--shadow-card)]',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {cluster.is_demo && <DemoBadge />}
        <RiskBadge level={cluster.risk_level} />
        <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-check-soft px-2.5 text-md font-semibold text-check tabular-nums">
          <GraphIcon aria-hidden className="size-5" weight="fill" />
          {cluster.case_count} hồ sơ nối nhau
        </span>
        <ReviewStatusBadge status={reviewStatus} />
      </div>
      <ul className="flex flex-col gap-1">
        {cluster.scenarios.map((s) => (
          <li key={s.id ?? 'chua-ro'} className="flex flex-col">
            <span className="font-bold text-brand-900">
              <span className="tabular-nums">{s.count}</span> · {s.name}
            </span>
            {s.furthest_step && (
              <span className="text-md text-ink-muted tabular-nums">
                Xa nhất tới bước {s.furthest_step.index}/{s.furthest_step.total}:{' '}
                {s.furthest_step.name}
              </span>
            )}
          </li>
        ))}
      </ul>
      <Chips label="Tài khoản nhận dùng chung" items={cluster.shared_accounts} />
      <Chips label="Số điện thoại dùng chung" items={cluster.shared_phones} />
      <Chips label="Tên miền dùng chung" items={cluster.shared_domains} />
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-md">
        {cluster.total_amount !== null && (
          <>
            <dt className="text-ink-muted">Tổng tiền nhắc tới</dt>
            <dd className="font-semibold tabular-nums">{formatVnd(cluster.total_amount)}</dd>
          </>
        )}
        <dt className="text-ink-muted">Đã báo cáo</dt>
        <dd className="font-semibold tabular-nums">
          {cluster.reported_count}/{cluster.case_count}
        </dd>
        <dt className="text-ink-muted">Hồ sơ đầu tiên</dt>
        <dd className="tabular-nums">{formatRelative(cluster.first_seen_at)}</dd>
        <dt className="text-ink-muted">Cập nhật</dt>
        <dd className="tabular-nums">{formatRelative(cluster.last_seen_at)}</dd>
      </dl>
      <div className="flex flex-col gap-2">
        <div role="group" aria-label="Xác minh cụm" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={isConfirmed}
            aria-busy={pendingButton === 'confirmed_scam' || undefined}
            onClick={() =>
              onReview(isConfirmed ? 'unreviewed' : 'confirmed_scam', 'confirmed_scam')
            }
            className={cn(
              'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-center text-sm leading-snug font-semibold select-none',
              'transition-[background-color,color,box-shadow,scale] duration-150 ease-out active:scale-[0.96]',
              'disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none',
              isConfirmed
                ? 'on-dark bg-danger text-on-danger shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]'
                : 'bg-surface text-danger shadow-[inset_0_0_0_1.5px_var(--color-danger-200)] hover:bg-danger-soft',
            )}
          >
            {pendingButton === 'confirmed_scam' ? (
              <CircleNotchIcon aria-hidden className="size-4 shrink-0 animate-spin" weight="bold" />
            ) : (
              <ShieldWarningIcon aria-hidden className="size-4 shrink-0" weight="fill" />
            )}
            <span>Xác nhận đường dây</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={isFalsePositive}
            aria-busy={pendingButton === 'false_positive' || undefined}
            onClick={() =>
              onReview(isFalsePositive ? 'unreviewed' : 'false_positive', 'false_positive')
            }
            className={cn(
              'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-center text-sm leading-snug font-semibold select-none',
              'transition-[background-color,color,box-shadow,scale] duration-150 ease-out active:scale-[0.96]',
              'disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none',
              isFalsePositive
                ? 'on-dark bg-safe text-on-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]'
                : 'bg-surface text-safe shadow-[inset_0_0_0_1.5px_var(--color-hairline)] hover:bg-safe-soft',
            )}
          >
            {pendingButton === 'false_positive' ? (
              <CircleNotchIcon aria-hidden className="size-4 shrink-0 animate-spin" weight="bold" />
            ) : (
              <CheckCircleIcon aria-hidden className="size-4 shrink-0" weight="fill" />
            )}
            <span>Báo động giả</span>
          </button>
        </div>
        {cluster.is_demo && (
          <p className="text-md text-ink-muted">
            Cụm mẫu chỉ để xem, không thay đổi trạng thái xác minh.
          </p>
        )}
        {Boolean(reviewError) && <InlineError error={reviewError} />}
      </div>
      <Button variant={active ? 'primary' : 'secondary'} aria-pressed={active} onClick={onToggle}>
        {active ? 'Bỏ lọc cụm này' : `Xem ${cluster.case_count} hồ sơ trong cụm`}
      </Button>
    </li>
  )
}

function isDemoCase(c: OpsCase) {
  return Boolean(c.is_demo) || c.id.startsWith('demo-') || c.id.startsWith('ops-mau-')
}

function OpsCard({ c, clusterSize }: { c: OpsCase; clusterSize?: number }) {
  const isDemo = isDemoCase(c)
  return (
    <li className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        {isDemo && <DemoBadge />}
        <RiskBadge level={c.risk_level} />
        {clusterSize && (
          <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-check-soft px-2.5 text-md font-semibold text-check tabular-nums">
            <GraphIcon aria-hidden className="size-5" weight="fill" />
            Trong cụm {clusterSize} hồ sơ
          </span>
        )}
        {c.reported ? (
          <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-safe-soft px-2.5 text-md font-semibold text-safe">
            <CheckCircleIcon aria-hidden className="size-5" weight="fill" />
            Đã báo cáo
          </span>
        ) : (
          !isDemo && (
            <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-ground px-2.5 text-md font-semibold text-ink-muted">
              <ClockIcon aria-hidden className="size-5" weight="fill" />
              Chưa báo cáo
            </span>
          )
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="font-bold text-brand-900">{c.scenario?.name ?? 'Chưa nhận ra kịch bản'}</p>
        <p className="text-md text-ink-muted tabular-nums">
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
        Mã hồ sơ: <span className="font-mono tabular-nums">{c.id}</span>
      </p>
    </li>
  )
}

function MetricTile({
  label,
  value,
  toneClass = 'text-brand-900',
}: {
  label: string
  value: string | number
  toneClass?: string
}) {
  return (
    <div className="min-w-0 rounded-[12px] bg-ground p-3">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn('mt-0.5 text-lg font-bold break-words tabular-nums', toneClass)}>
        {value}
      </dd>
    </div>
  )
}

function MetricsCard() {
  const { data, isPending, isError, refetch, isRefetching } = useOpsMetrics()

  return (
    <Card as="section" aria-labelledby="chi-so-van-hanh" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <PulseIcon aria-hidden className="size-5 shrink-0 text-brand-strong" weight="duotone" />
          <h2 id="chi-so-van-hanh" className="text-lg font-bold text-brand-900">
            Chỉ số vận hành
          </h2>
        </div>
        {data && (
          <span className="text-sm text-ink-muted tabular-nums">
            Tính từ {formatDateTime(data.started_at)}
          </span>
        )}
      </div>

      {isPending ? (
        <div role="status" aria-live="polite" className="grid grid-cols-2 gap-2.5">
          <span className="sr-only">Đang tải chỉ số vận hành</span>
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
        </div>
      ) : isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-ground p-3">
          <p className="text-md text-ink-muted">Chưa tải được chỉ số vận hành.</p>
          <Button variant="secondary" size="md" loading={isRefetching} onClick={() => refetch()}>
            Thử lại
          </Button>
        </div>
      ) : data.total_ai_calls === 0 ? (
        <>
          <p className="rounded-[12px] bg-ground p-3 text-md text-ink-muted">
            Chưa có lượt gọi AI nào kể từ lúc máy chủ khởi động.
          </p>
          <dl className="grid grid-cols-2 gap-2.5">
            <MetricTile label="Hồ sơ thật" value={data.real_cases_count} />
            <MetricTile
              label="Chuyển chậm hủy kịp"
              value={data.delayed_transfers_cancelled_count}
              toneClass={
                data.delayed_transfers_cancelled_count > 0 ? 'text-safe' : 'text-brand-900'
              }
            />
          </dl>
        </>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2.5">
            <MetricTile label="Lượt gọi AI" value={data.total_ai_calls} />
            <MetricTile
              label="Độ trễ P50 / P95"
              value={`${formatLatencySeconds(data.latency_p50_seconds)} / ${formatLatencySeconds(data.latency_p95_seconds)}`}
            />
            <MetricTile
              label="Tỷ lệ dự phòng"
              value={formatPercent(data.fallback_rate)}
              toneClass={data.fallback_rate > 0 ? 'text-check' : 'text-brand-900'}
            />
            <MetricTile
              label="Lỗi / quá giờ"
              value={formatPercent(data.error_or_timeout_rate)}
              toneClass={data.error_or_timeout_rate > 0 ? 'text-danger' : 'text-safe'}
            />
            <MetricTile label="Hồ sơ thật" value={data.real_cases_count} />
            <MetricTile
              label="Chuyển chậm hủy kịp"
              value={data.delayed_transfers_cancelled_count}
              toneClass={
                data.delayed_transfers_cancelled_count > 0 ? 'text-safe' : 'text-brand-900'
              }
            />
          </dl>
          <p className="text-sm text-ink-muted tabular-nums">
            CP1: {data.by_checkpoint.cp1.total_calls} · CP2: {data.by_checkpoint.cp2.total_calls} ·
            CP3: {data.by_checkpoint.cp3.total_calls} · {data.latency_sample_count} mẫu độ trễ gần
            nhất
          </p>
        </>
      )}
    </Card>
  )
}

/** Trang cho đội vận hành chống gian lận. Công khai, chỉ có dữ liệu đã che. */
export default function OpsPage() {
  const casesQuery = useOpsCases(30)
  const clustersQuery = useOpsClusters()
  const reviewMutation = useReviewOpsCluster()
  const [filter, setFilter] = useState<Filter>('all')
  const [clusterId, setClusterId] = useState<string | null>(null)
  const [pendingReview, setPendingReview] = useState<{
    clusterId: string
    button: ReviewButtonKind
  } | null>(null)
  const [reviewErrors, setReviewErrors] = useState<Record<string, unknown>>({})

  const items = casesQuery.data?.pages.flatMap((page) => page.items) ?? []
  const clusters = clustersQuery.data?.items ?? []
  const sizeById = new Map(clusters.map((c) => [c.id, c.case_count]))
  const activeCluster = clusters.find((c) => c.id === clusterId) ?? null
  const active = FILTERS.find((f) => f.id === filter)!
  const shown = items.filter(
    (c) => active.test(c) && (!activeCluster || c.cluster_id === activeCluster.id),
  )

  function handleReview(
    targetClusterId: string,
    status: ClusterReviewStatus,
    button: ReviewButtonKind,
  ) {
    setPendingReview({ clusterId: targetClusterId, button })
    setReviewErrors((prev) => {
      if (!(targetClusterId in prev)) return prev
      const next = { ...prev }
      delete next[targetClusterId]
      return next
    })
    reviewMutation.mutate(
      { clusterId: targetClusterId, status },
      {
        onError: (err) => {
          setReviewErrors((prev) => ({ ...prev, [targetClusterId]: err }))
        },
        onSettled: () => {
          setPendingReview((cur) => (cur?.clusterId === targetClusterId ? null : cur))
        },
      },
    )
  }

  return (
    <div className="flex flex-col pb-4">
      <PageHero label="Đội vận hành">
        <HeroChip />
        <HeroText>Hồ sơ nghi vấn người dùng gửi về.</HeroText>
      </PageHero>

      <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
        <div className="flex gap-2.5 rounded-[24px] bg-surface p-4 text-md text-ink shadow-raised">
          <EyeSlashIcon
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-brand-strong"
            weight="duotone"
          />
          <MoreText summary="Dữ liệu đã che, không có tin nhắn hay ảnh." className="min-w-0 flex-1">
            <p className="text-ink-muted">
              Tài khoản chỉ giữ 4 số cuối, số điện thoại giữ 4 số đầu và 3 số cuối, link chỉ giữ tên
              miền. Không có tiêu đề hồ sơ.
            </p>
          </MoreText>
        </div>

        <MetricsCard />

        {clusters.length > 0 && (
          <section aria-labelledby="cum-duong-day" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="cum-duong-day" className="text-lg font-bold text-brand-900">
                Cụm đường dây
              </h2>
              <p className="text-md text-ink-muted">
                Nhiều hồ sơ dùng chung tài khoản, số hoặc tên miền. Dữ liệu người dùng báo, chưa
                phải kết luận của ngân hàng hay công an.
              </p>
            </div>
            <ul className="flex flex-col gap-3">
              {clusters.map((cl) => (
                <ClusterCard
                  key={cl.id}
                  cluster={cl}
                  active={cl.id === clusterId}
                  pendingButton={pendingReview?.clusterId === cl.id ? pendingReview.button : null}
                  reviewError={reviewErrors[cl.id] ?? null}
                  onReview={(status, button) => handleReview(cl.id, status, button)}
                  onToggle={() => setClusterId(cl.id === clusterId ? null : cl.id)}
                />
              ))}
            </ul>
          </section>
        )}

        {activeCluster && (
          <p className="flex items-center justify-between gap-2 rounded-[16px] bg-check-soft p-3 text-md text-check">
            <span className="font-semibold tabular-nums">
              Đang xem {activeCluster.case_count} hồ sơ trong một cụm
            </span>
            <button
              type="button"
              onClick={() => setClusterId(null)}
              className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-semibold transition-[background-color,scale] duration-150 hover:bg-surface active:scale-[0.96]"
            >
              <XIcon aria-hidden className="size-5" weight="bold" />
              Bỏ lọc
            </button>
          </p>
        )}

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
                  'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-md font-medium transition-[background-color,color,scale] duration-150 active:scale-[0.96]',
                  filter === f.id
                    ? 'bg-brand-strong text-on-brand'
                    : 'bg-surface text-ink shadow-[inset_0_0_0_1.5px_var(--color-hairline)] hover:bg-brand-50',
                )}
              >
                {f.label}
                {casesQuery.data && <span className="tabular-nums opacity-80">{n}</span>}
              </button>
            )
          })}
        </div>

        {casesQuery.isPending ? (
          <SkeletonList count={3} label="Đang tải hồ sơ" />
        ) : casesQuery.isError ? (
          <ErrorState
            message={casesQuery.error.message}
            onRetry={() => void casesQuery.refetch()}
            retrying={casesQuery.isRefetching}
          />
        ) : (
          <>
            {shown.length === 0 ? (
              <EmptyState title="Không có hồ sơ nào" description="Thử chọn bộ lọc khác." />
            ) : (
              <ul className="flex flex-col gap-3">
                {shown.map((c) => (
                  <OpsCard
                    key={c.id}
                    c={c}
                    clusterSize={c.cluster_id ? sizeById.get(c.cluster_id) : undefined}
                  />
                ))}
              </ul>
            )}

            {casesQuery.hasNextPage && (
              <Button
                variant="secondary"
                block
                loading={casesQuery.isFetchingNextPage}
                onClick={() => void casesQuery.fetchNextPage()}
              >
                Xem thêm hồ sơ
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
