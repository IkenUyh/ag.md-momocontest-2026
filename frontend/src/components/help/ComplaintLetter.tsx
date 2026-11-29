import { CheckIcon, CopyIcon, DownloadSimpleIcon, FileTextIcon } from '@phosphor-icons/react'
import { useCopy } from '../../lib/useCopy'
import { highlightBlanks } from './highlightBlanks'
import { Button } from '../ui/Button'

/** Đơn tố giác soạn sẵn từ hồ sơ. Người dùng chép hoặc tải về rồi tự điền chỗ trống. */
export function ComplaintLetter({
  text,
  fileName,
  fallback = false,
}: {
  text: string
  fileName: string
  fallback?: boolean
}) {
  const { copied, failed, copy } = useCopy()

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section aria-labelledby="don-to-giac" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2
          id="don-to-giac"
          className="flex items-center gap-2 text-lg font-bold text-brand-900"
        >
          <FileTextIcon aria-hidden className="size-6 text-brand-strong" weight="duotone" />
          Đơn tố giác soạn sẵn
        </h2>
        <p className="text-md text-ink-muted">
          Các chỗ tô vàng trong ngoặc vuông là phần bạn tự điền trước khi nộp cho công an.
        </p>
        {fallback && (
          <p className="mt-1 rounded-[12px] bg-check-soft px-3 py-2 text-md text-check">
            Đơn theo mẫu, bạn đọc kỹ và sửa lại
          </p>
        )}
      </div>
      <div className="max-h-96 overflow-y-auto rounded-[20px] bg-surface p-4 text-md leading-relaxed whitespace-pre-wrap shadow-card ring-1 ring-hairline">
        {highlightBlanks(text)}
      </div>
      {failed && (
        <p role="alert" className="rounded-[12px] bg-check-soft px-4 py-3 text-md text-check">
          Máy chưa cho chép tự động. Bạn bấm Tải về, hoặc nhấn giữ vào đơn để chép.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          variant="secondary"
          className="px-3!"
          onClick={() => copy(text)}
          icon={
            copied ? (
              <CheckIcon aria-hidden className="size-5" weight="bold" />
            ) : (
              <CopyIcon aria-hidden className="size-5" weight="bold" />
            )
          }
        >
          <span aria-live="polite">{copied ? 'Đã chép' : 'Chép đơn'}</span>
        </Button>
        <Button
          variant="secondary"
          className="px-3!"
          onClick={download}
          icon={<DownloadSimpleIcon aria-hidden className="size-5" weight="bold" />}
        >
          Tải về
        </Button>
      </div>
    </section>
  )
}
