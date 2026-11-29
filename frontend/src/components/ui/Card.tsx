import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'li'
  /** Khoảng đệm trong: md 16px, lg 24px */
  padding?: 'none' | 'md' | 'lg'
}

const PADDING = { none: '', md: 'p-4', lg: 'p-6' }

export function Card({ as: Tag = 'div', padding = 'md', className, ...rest }: CardProps) {
  return (
    <Tag
      className={cn('rounded-[20px] bg-surface shadow-card', PADDING[padding], className)}
      {...rest}
    />
  )
}
