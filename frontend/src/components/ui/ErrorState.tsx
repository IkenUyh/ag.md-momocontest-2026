import { ArrowClockwiseIcon, CloudSlashIcon } from '@phosphor-icons/react'
import { Button } from './Button'

type ErrorStateProps = {
  title?: string
  /** Lời nhắn tiếng Việt, thường lấy từ ApiError.message */
  message?: string
  onRetry?: () => void
  retrying?: boolean
}

export function ErrorState({
  title = 'Chưa tải được nội dung',
  message = 'Có trục trặc khi kết nối. Bạn thử lại nhé.',
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-4 rounded-[20px] bg-surface px-5 py-8 text-center shadow-card"
    >
      <span className="grid size-14 place-items-center rounded-full bg-danger-soft text-danger">
        <CloudSlashIcon aria-hidden className="size-7" weight="duotone" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-ink-muted">{message}</p>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          onClick={onRetry}
          loading={retrying}
          icon={<ArrowClockwiseIcon aria-hidden className="size-5" weight="bold" />}
        >
          Thử lại
        </Button>
      )}
    </div>
  )
}
