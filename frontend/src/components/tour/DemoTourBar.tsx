import { CaretLeftIcon, CaretRightIcon, CheckIcon, XIcon } from '@phosphor-icons/react'
import { cn } from '../../lib/cn'
import { useDemoTour } from './tourContext'

/** Thanh hướng dẫn dùng thử 4 bước, dính phía trên thanh điều hướng dưới và không che nội dung cuối trang. */
export function DemoTourBar({ withNav = true }: { withNav?: boolean }) {
  const { step, total, current, nextStep, prevStep, closeTour } = useDemoTour()

  if (step === null || !current) return null

  const isLast = step >= total

  return (
    <aside
      aria-label="Hướng dẫn dùng thử"
      className={cn(
        'on-dark sticky z-20 mx-3 rounded-xl bg-brand-900 px-3 py-2.5 text-on-brand shadow-[0_8px_24px_rgb(61_10_36/0.28)]',
        // Có thanh điều hướng thì nổi cao hơn nút Quét QR tròn đang nhô lên giữa thanh
        withNav
          ? 'bottom-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+2.75rem)]'
          : 'bottom-3 mb-[env(safe-area-inset-bottom)]',
      )}
    >
      <p className="text-md leading-snug text-brand-50">
        <span className="font-semibold text-brand-200 tabular-nums">
          Bước {step}/{total}:{' '}
        </span>
        {current.text}
      </p>

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={prevStep}
          disabled={step <= 1}
          className="inline-flex min-h-tap shrink-0 items-center justify-center gap-1 rounded-lg bg-brand-800 px-2.5 text-sm font-semibold whitespace-nowrap text-on-brand transition-[background-color,scale] duration-150 hover:bg-brand-strong active:scale-[0.96] disabled:pointer-events-none disabled:opacity-45"
        >
          <CaretLeftIcon aria-hidden className="size-4 shrink-0" weight="bold" />
          Quay lại
        </button>

        <button
          type="button"
          onClick={nextStep}
          className="inline-flex min-h-tap flex-1 items-center justify-center gap-1 rounded-lg bg-surface px-2.5 text-sm font-semibold whitespace-nowrap text-brand-900 transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
        >
          {isLast ? 'Xong' : 'Tiếp'}
          {isLast ? (
            <CheckIcon aria-hidden className="size-4 shrink-0" weight="bold" />
          ) : (
            <CaretRightIcon aria-hidden className="size-4 shrink-0" weight="bold" />
          )}
        </button>

        <button
          type="button"
          onClick={closeTour}
          className="inline-flex min-h-tap shrink-0 items-center justify-center gap-1 rounded-lg bg-brand-800 px-2.5 text-sm font-medium whitespace-nowrap text-brand-100 transition-[background-color,scale] duration-150 hover:bg-brand-strong active:scale-[0.96]"
        >
          <XIcon aria-hidden className="size-4 shrink-0" weight="bold" />
          Tắt
        </button>
      </div>
    </aside>
  )
}
