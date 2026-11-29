import { BellRingingIcon, XIcon } from '@phosphor-icons/react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

type NotificationToastProps = {
  open: boolean
  title: string
  description?: string
  action?: { label: string; to: string }
  onDismiss: () => void
  /** Khi trang có BottomNav, đẩy toast lên trên nút Quét QR nhô ở giữa */
  withNav?: boolean
}

/** Thông báo nổi ở đáy màn hình, dùng transition .t-toast của transitions.dev. */
export function NotificationToast({
  open,
  title,
  description,
  action,
  onDismiss,
  withNav = true,
}: NotificationToastProps) {
  const toastNode = (
    <div
      aria-hidden={!open || undefined}
      className={cn(
        'pointer-events-none fixed inset-x-0 z-30 mx-auto max-w-app px-3',
        withNav
          ? 'bottom-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+2.5rem)]'
          : 'bottom-4 mb-[env(safe-area-inset-bottom)]',
      )}
    >
      <aside
        role="status"
        aria-live="polite"
        className={cn(
          't-toast flex items-start gap-3 rounded-[20px] bg-surface p-3.5 shadow-raised ring-1 ring-brand-200',
          open ? 'is-open pointer-events-auto' : 'pointer-events-none',
        )}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand">
          <BellRingingIcon aria-hidden className="size-5" weight="duotone" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-brand-900">{title}</p>
          {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
          {action && (
            <Link
              to={action.to}
              tabIndex={open ? undefined : -1}
              className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline underline-offset-4"
            >
              {action.label}
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          tabIndex={open ? undefined : -1}
          aria-label="Đóng thông báo"
          className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
        >
          <XIcon aria-hidden className="size-4" weight="bold" />
        </button>
      </aside>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(toastNode, document.body) : toastNode
}
