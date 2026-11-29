import { useId, useState, type ReactNode } from 'react'
import { CaretDownIcon } from '@phosphor-icons/react'
import { cn } from '../../lib/cn'

type MoreTextProps = {
  /** Câu ngắn luôn hiện */
  summary: ReactNode
  /** Phần giải thích thêm, chỉ hiện khi bấm "Xem thêm" */
  children: ReactNode
  className?: string
}

/*
  Đoạn giải thích rút còn một câu, phần còn lại mở ra tại chỗ.
  Chuyển động theo recipe Accordion (21-accordion) của transitions.dev.
*/
export function MoreText({ summary, children, className }: MoreTextProps) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div className={cn('t-acc flex flex-col', className)} data-open={open ? 'true' : 'false'}>
      <p>{summary}</p>
      <div id={panelId} className="t-acc-panel" inert={!open}>
        <div className="t-acc-panel-inner">
          <div className="pt-1.5">{children}</div>
        </div>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-full px-1 text-sm font-semibold text-brand-strong underline-offset-4 hover:underline"
      >
        {open ? 'Thu gọn' : 'Xem thêm'}
        <span className="t-acc-chevron">
          <CaretDownIcon aria-hidden className="size-4" weight="bold" />
        </span>
      </button>
    </div>
  )
}
