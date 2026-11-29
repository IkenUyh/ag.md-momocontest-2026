import type { ReactNode } from 'react'
import { TrayIcon, type Icon as PhIcon } from '@phosphor-icons/react'

type EmptyStateProps = {
  title: string
  description?: string
  icon?: PhIcon
  /** Nút hoặc link gợi ý bước tiếp theo */
  action?: ReactNode
}

export function EmptyState({ title, description, icon: Icon = TrayIcon, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-[20px] border-2 border-dashed border-hairline bg-surface/65 px-5 py-8 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand">
        <Icon aria-hidden className="size-7" weight="duotone" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}
