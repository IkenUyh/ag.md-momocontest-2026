import { cn } from '../../lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
export type ButtonSize = 'md' | 'lg'

export type StyleProps = {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Chiếm hết chiều ngang */
  block?: boolean
}

/*
  Nút đặc có viền sáng mảnh phía trên và bóng cùng màu, nhấn vào thì bóng thu lại.
  Nút viền dùng viền 1.5px, nền trắng.
*/
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'on-dark bg-brand text-on-brand hover:bg-brand-strong shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_4px_12px_-4px_var(--color-brand-strong)] active:shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_4px_-2px_var(--color-brand-strong)]',
  secondary:
    'bg-surface text-brand-strong shadow-[inset_0_0_0_1.5px_var(--color-brand),0_1px_2px_rgb(61_10_36/0.06)] hover:bg-brand-soft',
  danger:
    'on-dark bg-danger text-on-danger hover:bg-danger-strong shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_4px_12px_-4px_var(--color-danger-strong)] active:shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_4px_-2px_var(--color-danger-strong)]',
  ghost: 'bg-transparent text-brand-strong hover:bg-brand-soft',
}

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-tap px-5 py-2.5 text-base leading-snug',
  lg: 'min-h-tap-lg px-6 py-2.5 text-lg leading-snug',
}

/** Class dùng chung cho <button> và <Link> trông như nút. */
export function buttonClasses({ variant = 'primary', size = 'md', block }: StyleProps = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-md text-center font-semibold select-none',
    'transition-[background-color,box-shadow,scale] duration-150 ease-out active:scale-[0.96]',
    'disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none',
    VARIANTS[variant],
    SIZES[size],
    block && 'w-full',
  )
}
