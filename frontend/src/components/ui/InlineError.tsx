import { ArrowClockwiseIcon, UploadSimpleIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { errorMessage } from '../../api/client'
import { cn } from '../../lib/cn'

type Props = {
  /** Lỗi từ mutation hoặc query. Lời nhắn lấy từ ApiError.message (tiếng Việt do BE viết). */
  error: unknown
  /** Gửi lại đúng dữ liệu vừa nhập. Bỏ trống khi gửi lại cũng không khác (ví dụ dữ liệu sai). */
  onRetry?: () => void
  retryLabel?: string
  /** Hành động thay thế khi không thể thử lại y như cũ (ví dụ chọn ảnh khác). */
  action?: { label: string; onClick: () => void }
  className?: string
}

/**
  Lỗi nằm ngay dưới form. Dữ liệu người dùng vừa nhập vẫn giữ nguyên trong form,
  nên "Thử lại" gửi lại y như cũ mà không bắt nhập lại.
*/
export function InlineError({
  error,
  onRetry,
  retryLabel = 'Thử lại',
  action,
  className,
}: Props) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-2 rounded-md bg-danger-soft px-4 py-3 text-danger',
        className,
      )}
    >
      <p className="flex gap-2 text-md">
        <WarningCircleIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="fill" />
        <span>{errorMessage(error)}</span>
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full bg-surface px-4 text-md font-semibold text-danger shadow-[inset_0_0_0_1.5px_var(--color-danger)] transition-[background-color,scale] duration-150 hover:bg-danger-soft active:scale-[0.96]"
        >
          <ArrowClockwiseIcon aria-hidden className="size-5" weight="bold" />
          {retryLabel}
        </button>
      )}
      {!onRetry && action && (
        <button
          type="button"
          onClick={action.onClick}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full bg-surface px-4 text-md font-semibold text-danger shadow-[inset_0_0_0_1.5px_var(--color-danger)] transition-[background-color,scale] duration-150 hover:bg-danger-soft active:scale-[0.96]"
        >
          <UploadSimpleIcon aria-hidden className="size-5" weight="bold" />
          {action.label}
        </button>
      )}
    </div>
  )
}
