import { CaretLeftIcon } from '@phosphor-icons/react'
import { useLocation, useNavigate } from 'react-router-dom'
import { APP_NAME } from '../../config'
import { Logo } from './Logo'

type TopBarProps = {
  /** Tiêu đề trang con. Bỏ trống ở trang chủ: hiện logo và tên ví. */
  title?: string
  showBack?: boolean
}

export function TopBar({ title, showBack = false }: TopBarProps) {
  const navigate = useNavigate()
  const location = useLocation()

  // Mở thẳng link (không có lịch sử trong app) thì quay về trang chủ
  const goBack = () => (location.key === 'default' ? navigate('/') : navigate(-1))

  if (!title) {
    return (
      <header className="on-dark sticky top-0 z-20 bg-brand-strong text-on-brand">
        <div className="flex h-topbar items-center gap-2.5 px-4">
          <Logo className="size-8 shrink-0" />
          <span className="truncate text-xl font-semibold">{APP_NAME}</span>
        </div>
      </header>
    )
  }

  return (
    <header className="on-dark sticky top-0 z-20 bg-brand-strong text-on-brand">
      <div className="grid h-topbar grid-cols-[3rem_1fr_3rem] items-center px-1">
        {showBack ? (
          <button
            type="button"
            onClick={goBack}
            aria-label="Quay lại"
            className="grid size-12 place-items-center rounded-full transition-[background-color] duration-150 hover:bg-brand-800 active:bg-brand-800"
          >
            <CaretLeftIcon aria-hidden className="size-6" weight="bold" />
          </button>
        ) : (
          <span />
        )}
        <h1 className="truncate text-center text-lg font-semibold">{title}</h1>
        <span />
      </div>
    </header>
  )
}
