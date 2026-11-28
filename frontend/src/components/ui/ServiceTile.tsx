import type { Icon as PhIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

export type ServiceTileProps = {
  to: string
  label: string
  Icon: PhIcon
  iconClassName?: string
  /** Nhãn ngắn nổi ở góc trên phải của ô icon, ví dụ "Mới" */
  badge?: string
  /** Nền ô vuông chứa icon (mặc định nền trắng) */
  tileClassName?: string
  labelClassName?: string
}

/** Ô chức năng trong lưới 4 cột: icon nét màu trong ô vuông bo góc, nhãn tối đa 2 dòng. */
export function ServiceTile({
  to,
  label,
  Icon,
  iconClassName = 'text-brand',
  badge,
  tileClassName,
  labelClassName,
}: ServiceTileProps) {
  return (
    <Link
      to={to}
      className="group flex min-h-18 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-1.5 text-center transition-[background-color,scale] duration-150 hover:bg-surface/65 active:scale-[0.96]"
    >
      <span
        className={cn(
          'relative grid size-12 shrink-0 place-items-center rounded-2xl bg-surface shadow-card',
          tileClassName,
        )}
      >
        <Icon aria-hidden className={cn('size-6', iconClassName)} weight="duotone" />
        {badge && (
          <span className="t-badge -top-1.5 -right-2.5" data-open="true">
            <span className="t-badge-dot rounded-full bg-brand px-1.5 py-0.5 text-xs leading-none font-bold text-on-brand shadow-card">
              {badge}
            </span>
          </span>
        )}
      </span>
      <span
        className={cn(
          'line-clamp-2 max-w-full text-xs leading-[1.25] font-medium tracking-[-0.01em] text-ink',
          labelClassName,
        )}
      >
        {label}
      </span>
    </Link>
  )
}
