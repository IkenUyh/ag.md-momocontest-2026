import type { RiskLevel } from '../../api/types'
import { cn } from '../../lib/cn'
import { RISK_META } from './risk'

type RiskBadgeProps = {
  level: RiskLevel
  /** md cho danh sách, lg cho kết luận nổi bật */
  size?: 'md' | 'lg'
  /** Thay chữ mặc định, ví dụ "Nguy hiểm: giả danh công an" */
  label?: string
  className?: string
}

export function RiskBadge({ level, size = 'md', label, className }: RiskBadgeProps) {
  const { label: defaultLabel, Icon, className: tone } = RISK_META[level]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm font-semibold',
        size === 'md' ? 'min-h-8 px-2.5 text-md' : 'min-h-11 px-3.5 text-lg',
        tone,
        className,
      )}
    >
      <Icon aria-hidden className={size === 'md' ? 'size-5' : 'size-6'} weight="fill" />
      <span>
        <span className="sr-only">Mức rủi ro: </span>
        {label ?? defaultLabel}
      </span>
    </span>
  )
}
