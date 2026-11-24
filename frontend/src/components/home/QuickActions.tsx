import type { Icon as PhIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

export type QuickAction = {
  to: string
  label: string
  Icon: PhIcon
  tone: 'green' | 'deep' | 'red'
}

/* Ô chuyển màu từ sáng (trên trái) sang đậm (dưới phải), viền sáng mảnh phía trên và bóng cùng màu */
const TONES = {
  green:
    'bg-[linear-gradient(145deg,var(--color-tile-green-from),var(--color-tile-green-to))] shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_6px_14px_-5px_var(--color-tile-green-to)]',
  deep: 'bg-[linear-gradient(145deg,var(--color-tile-deep-from),var(--color-tile-deep-to))] shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_6px_14px_-5px_var(--color-tile-deep-to)]',
  red: 'bg-[linear-gradient(145deg,var(--color-tile-red-from),var(--color-tile-red-to))] shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_6px_14px_-5px_var(--color-tile-red-to)]',
}

/** Hàng ô tác vụ trong thẻ số dư, kiểu quen thuộc của app ví. */
export function QuickActions({ items }: { items: QuickAction[] }) {
  return (
    <ul className="grid grid-cols-3 gap-1">
      {items.map(({ to, label, Icon, tone }) => (
        <li key={to}>
          <Link
            to={to}
            className="group flex h-full flex-col items-center gap-2.5 rounded-lg px-1 pt-2 pb-1.5 text-center transition-[background-color] duration-150 hover:bg-brand-50"
          >
            <span
              className={cn(
                'grid size-14 place-items-center rounded-[18px] text-white',
                'transition-[scale] duration-150 ease-out group-active:scale-[0.94]',
                TONES[tone],
              )}
            >
              <Icon aria-hidden className="size-8" weight="duotone" />
            </span>
            <span className="text-md leading-snug font-medium">{label}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
