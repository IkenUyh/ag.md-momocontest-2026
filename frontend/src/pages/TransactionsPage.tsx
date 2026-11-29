import { useState } from 'react'
import { ReceiptIcon, SparkleIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { useTransfers } from '../api/queries'
import type { TransferHistoryItem } from '../api/types'
import { TransactionRow } from '../components/transactions/TransactionRow'
import { Button, ButtonLink } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorState } from '../components/ui/ErrorState'
import { Skeleton } from '../components/ui/Skeleton'
import { formatMonthHeading, formatVnd, vnYearMonth } from '../lib/format'

type MonthGroup = {
  key: string
  heading: string
  items: TransferHistoryItem[]
}

function groupByMonth(items: TransferHistoryItem[]): MonthGroup[] {
  const groups: MonthGroup[] = []
  const byKey = new Map<string, MonthGroup>()

  for (const item of items) {
    const { year, month, key } = vnYearMonth(item.created_at)
    let group = byKey.get(key)
    if (!group) {
      group = { key, heading: formatMonthHeading(year, month), items: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
}

function TransactionsSkeleton() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-5">
      <span className="sr-only">Đang tải lịch sử giao dịch</span>
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-4 shadow-raised">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-6 w-28 rounded-full" />
        </div>
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2.5">
          <Skeleton className="h-20 rounded-[8px]" />
          <Skeleton className="h-20 rounded-[8px]" />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl bg-surface shadow-card">
        <div className="bg-info-soft px-4 py-2.5">
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="divide-y divide-hairline">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-start gap-3 px-4 py-3.5">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex justify-between gap-3">
                  <Skeleton className="h-5 w-36" />
                  <Skeleton className="h-5 w-24" />
                </div>
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-5 w-28" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function TransactionsPage() {
  const query = useTransfers(50)
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const [nowYm] = useState(() => vnYearMonth(new Date()))

  const thisMonthItems = items.filter((item) => vnYearMonth(item.created_at).key === nowYm.key)
  const checkedCount = thisMonthItems.length
  const savedAmount = thisMonthItems.reduce((sum, item) => {
    const risky = item.risk_level === 'check' || item.risk_level === 'danger'
    return risky && item.outcome === 'cancelled' ? sum + item.amount : sum
  }, 0)

  const monthGroups = groupByMonth(items)

  return (
    <div className="flex flex-col gap-5 px-4 pt-2 pb-6">
      {query.isPending ? (
        <TransactionsSkeleton />
      ) : query.isError ? (
        <ErrorState
          title="Chưa tải được giao dịch"
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : (
        <>
          <section
            aria-labelledby="tong-quan-thang"
            className="flex flex-col gap-3 rounded-[20px] bg-surface p-3.5 shadow-raised"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="tong-quan-thang" className="text-lg font-bold text-brand-900 tabular-nums">
                Tổng quan tháng {nowYm.month}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[linear-gradient(90deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-1 text-xs font-medium text-ai">
                Bảo mật bởi AI
                <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
              </span>
            </div>

            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2.5">
              <div className="flex flex-col gap-1 rounded-[10px] bg-brand-50 p-3">
                <span className="text-xs text-ink-muted">Đã kiểm tra</span>
                <p className="flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-brand-900 tabular-nums">
                    {checkedCount}
                  </span>
                  <span className="text-xs text-ink-muted">giao dịch</span>
                </p>
              </div>

              <div className="flex flex-col gap-1 rounded-[10px] bg-safe-soft/75 p-3">
                <span className="text-xs text-safe">Tiền đã giữ lại</span>
                <p className="text-lg font-bold whitespace-nowrap text-safe tabular-nums">
                  {formatVnd(savedAmount)}
                </p>
              </div>
            </div>

            <p className="text-xs text-ink-muted">
              Tính từ các giao dịch thử trên thiết bị này.
            </p>
          </section>

          <section aria-labelledby="giao-dich-gan-day" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="giao-dich-gan-day" className="text-lg font-bold text-brand-900">
                Giao dịch gần đây
              </h2>
              <Link
                to="/transfer"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline-offset-4 hover:underline"
              >
                Chuyển tiền mới
              </Link>
            </div>

            {items.length === 0 ? (
              <EmptyState
                icon={ReceiptIcon}
                title="Chưa có giao dịch nào"
                description="Thử kiểm tra một giao dịch chuyển tiền để xem cách trợ lý hỏi chuyện và lưu lại tại đây."
                action={
                  <ButtonLink to="/transfer" size="lg">
                    Thử chuyển tiền mẫu
                  </ButtonLink>
                }
              />
            ) : (
              <div className="flex flex-col gap-4">
                {monthGroups.map((group) => (
                  <div
                    key={group.key}
                    className="overflow-hidden rounded-[20px] bg-surface shadow-card"
                  >
                    <div className="flex items-center justify-between bg-info-soft px-4 py-2 text-sm font-semibold text-info">
                      <span>{group.heading}</span>
                      <span className="text-xs font-medium tabular-nums">
                        {group.items.length} giao dịch
                      </span>
                    </div>
                    <ul className="divide-y divide-hairline">
                      {group.items.map((item) => (
                        <TransactionRow key={item.id} item={item} />
                      ))}
                    </ul>
                  </div>
                ))}

                {query.hasNextPage && (
                  <Button
                    variant="secondary"
                    block
                    loading={query.isFetchingNextPage}
                    onClick={() => void query.fetchNextPage()}
                  >
                    Xem thêm giao dịch
                  </Button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
