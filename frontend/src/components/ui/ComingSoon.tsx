import { HammerIcon } from '@phosphor-icons/react'

/** Trang tạm cho route chưa làm. Tiêu đề nằm trên thanh trên, đây là dòng "Đang làm". */
export function ComingSoon({ note }: { note?: string }) {
  return (
    <div className="px-4 pt-6">
      <div className="flex flex-col items-center gap-3 rounded-xl bg-surface px-5 py-8 text-center shadow-card">
        <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand-strong">
          <HammerIcon aria-hidden className="size-7" weight="duotone" />
        </span>
        <p className="text-lg font-semibold">Đang làm</p>
        {note && <p className="text-ink-muted">{note}</p>}
      </div>
    </div>
  )
}
