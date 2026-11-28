import { SparkleIcon } from '@phosphor-icons/react'
import { cn } from '../../lib/cn'

/** Nhãn nhỏ gắn trên thẻ hoặc khối dữ liệu demo. */
export function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex min-h-8 items-center gap-1.5 rounded-sm bg-brand-100 px-2.5 text-md font-semibold tracking-wide text-brand-900 shadow-[inset_0_0_0_1px_var(--color-brand-300)]',
        className,
      )}
    >
      <SparkleIcon aria-hidden className="size-4 shrink-0 text-brand-strong" weight="fill" />
      MẪU MÔ PHỎNG
    </span>
  )
}

/** Bảng thông báo ở đầu màn hình khi người dùng đang xem dữ liệu demo. */
export function DemoBanner({
  message = 'Dữ liệu dựng sẵn bằng tên và số giả để bạn xem thử.',
  className,
}: {
  message?: string
  className?: string
}) {
  return (
    <aside
      role="note"
      aria-label="Mẫu mô phỏng"
      className={cn(
        'flex flex-col gap-1.5 rounded-xl bg-brand-50 p-3.5 text-brand-900 shadow-[inset_0_0_0_1.5px_var(--color-brand-300)]',
        className,
      )}
    >
      <span className="inline-flex min-h-7 items-center gap-1.5 self-start rounded-sm bg-brand-800 px-2.5 text-md font-semibold tracking-wide text-on-brand">
        <SparkleIcon aria-hidden className="size-4 shrink-0" weight="fill" />
        MẪU MÔ PHỎNG
      </span>
      <p className="text-md text-brand-900">{message}</p>
    </aside>
  )
}
