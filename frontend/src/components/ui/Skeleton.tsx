import { cn } from '../../lib/cn'

/** Một khối xám nhấp nháy nhẹ. Đặt kích thước bằng className. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse-soft rounded-sm bg-skeleton', className)} />
}

/** Khung đang tải cho một danh sách thẻ. Trình đọc màn hình chỉ nghe "Đang tải". */
export function SkeletonList({
  count = 3,
  label = 'Đang tải',
}: {
  count?: number
  label?: string
}) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  )
}
