import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { CircleNotchIcon } from '@phosphor-icons/react'
import { cn } from '../../lib/cn'
import { buttonClasses, type StyleProps } from './buttonClasses'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  StyleProps & {
    /** Đang xử lý: khoá nút và hiện vòng quay */
    loading?: boolean
    icon?: ReactNode
  }

export function Button({
  variant,
  size,
  block,
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClasses({ variant, size, block }), className)}
      {...rest}
    >
      {loading ? (
        <CircleNotchIcon aria-hidden className="size-5 animate-spin" weight="bold" />
      ) : (
        icon
      )}
      {children}
    </button>
  )
}

type ButtonLinkProps = LinkProps & StyleProps & { icon?: ReactNode }

export function ButtonLink({
  variant,
  size,
  block,
  icon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={cn(buttonClasses({ variant, size, block }), className)} {...rest}>
      {icon}
      {children}
    </Link>
  )
}
