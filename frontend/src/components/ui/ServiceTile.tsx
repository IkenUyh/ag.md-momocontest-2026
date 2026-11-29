import type { ComponentType, CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

/** Icon tự vẽ trong src/assets/icons: nét currentColor, mảng nhạt lấy từ biến --icon-soft */
export type TileIcon = ComponentType<{ className?: string }>

/** Màu nền rất nhạt riêng từng ô, nét icon cùng tông đậm hơn */
export type TileTint = 'pink' | 'plum' | 'violet' | 'red' | 'blue' | 'neutral'

const TINTS: Record<TileTint, { tile: string; icon: string; soft: string }> = {
  pink: { tile: 'bg-brand-50', icon: 'text-brand', soft: 'var(--color-brand-100)' },
  plum: { tile: 'bg-plum-soft', icon: 'text-plum', soft: 'var(--color-plum-200)' },
  violet: { tile: 'bg-ai-soft', icon: 'text-ai', soft: 'var(--color-ai-200)' },
  red: { tile: 'bg-danger-soft', icon: 'text-danger', soft: 'var(--color-danger-200)' },
  blue: { tile: 'bg-info-soft', icon: 'text-info', soft: 'var(--color-info-200)' },
  neutral: { tile: 'bg-ground', icon: 'text-ink-muted', soft: 'var(--color-hairline)' },
}

export type ServiceTileProps = {
  to: string
  /** Tối đa 2 từ, luôn một dòng */
  label: string
  Icon: TileIcon
  tint?: TileTint
  /** Nhãn ngắn nổi ở góc trên phải của ô icon, ví dụ "Mới" */
  badge?: string
}

/*
  Ô chức năng kiểu ví: icon tự vẽ 30px trong ô vuông 52px bo 16px, nền màu rất nhạt
  riêng từng ô, bóng mảnh. Nhãn một dòng bên dưới.
*/
export function ServiceTile({ to, label, Icon, tint = 'pink', badge }: ServiceTileProps) {
  const t = TINTS[tint]
  return (
    <Link
      to={to}
      className="group flex min-h-20 flex-col items-center gap-1.5 rounded-2xl py-1 text-center transition-[scale] duration-150 active:scale-[0.96]"
    >
      <span
        style={{ '--icon-soft': t.soft } as CSSProperties}
        className={cn(
          'relative grid size-[3.25rem] shrink-0 place-items-center rounded-2xl shadow-tile',
          'ring-1 ring-white transition-[box-shadow] duration-150 group-hover:shadow-card',
          t.tile,
        )}
      >
        <Icon className={cn('size-[1.875rem]', t.icon)} />
        {badge && (
          <span className="t-badge -top-1.5 -right-2.5" data-open="true">
            <span className="t-badge-dot rounded-full bg-brand px-1.5 py-0.5 text-xs leading-none font-bold text-on-brand shadow-card">
              {badge}
            </span>
          </span>
        )}
      </span>
      <span className="text-xs leading-[1.25] font-semibold tracking-[-0.015em] whitespace-nowrap text-ink">
        {label}
      </span>
    </Link>
  )
}
