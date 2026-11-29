import { useEffect, useId, useRef } from 'react'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/buttonClasses'
import { InlineError } from '../ui/InlineError'

type Props = {
  open: boolean
  title: string
  loading: boolean
  error: unknown
  onCancel: () => void
  onConfirm: () => void
}

/** Hộp thoại xác nhận trước khi xóa vĩnh viễn một hồ sơ. */
export function DeleteCaseDialog({ open, title, loading, error, onCancel, onConfirm }: Props) {
  const titleId = useId()
  const descId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const onCancelRef = useRef(onCancel)

  useEffect(() => {
    onCancelRef.current = onCancel
  })

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loading) {
        onCancelRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, loading])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="flex w-full max-w-[420px] flex-col gap-4 rounded-[20px] bg-surface p-5 shadow-raised"
      >
        <div className="flex flex-col gap-2">
          <h2 id={titleId} className="text-lg font-bold text-brand-900">
            Xóa hồ sơ này?
          </h2>
          <p id={descId} className="text-base text-ink-muted">
            Hồ sơ “{title}” cùng toàn bộ ảnh đã lưu, bằng chứng, báo cáo và link chia sẻ sẽ bị xóa
            hết. Thao tác này không thể khôi phục được.
          </p>
        </div>

        {Boolean(error) && <InlineError error={error} />}

        <div className="flex flex-col gap-3">
          <Button variant="danger" block loading={loading} onClick={onConfirm}>
            Xóa hồ sơ
          </Button>
          <button
            ref={cancelRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className={buttonClasses({ variant: 'secondary', block: true })}
          >
            Không, giữ lại
          </button>
        </div>
      </div>
    </div>
  )
}
