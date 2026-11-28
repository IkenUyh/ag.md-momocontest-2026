import { useEffect, useState } from 'react'
import { ArrowLeftIcon, HeadsetIcon, HouseIcon } from '@phosphor-icons/react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { APP_NAME } from '../../config'
import { cn } from '../../lib/cn'
import { Logo } from './Logo'

type TopBarProps = {
  /** Tiêu đề trang con. Bỏ trống ở trang chủ: hiện logo và tên ví. */
  title?: string
  showBack?: boolean
  /** Ẩn cụm nút hỗ trợ và về trang chủ (trang người thân mở từ link) */
  bare?: boolean
}

/** true khi trang đã cuộn khỏi đỉnh, để thanh trên đổi từ trong suốt sang nền trắng */
function useScrolled(threshold = 4) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return scrolled
}

/*
  Thanh trên theo bố cục ví: nằm trong suốt trên nền gradient của tab,
  cuộn xuống thì thành nền trắng có bóng mảnh. Nút quay lại tròn bên trái,
  tiêu đề đậm canh trái, bên phải là viên thuốc gom nút hỗ trợ và về trang chủ.
*/
export function TopBar({ title, showBack = false, bare = false }: TopBarProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const scrolled = useScrolled()

  // Mở thẳng link (không có lịch sử trong app) thì quay về trang chủ
  const goBack = () => (location.key === 'default' ? navigate('/') : navigate(-1))
  const isHome = !title

  return (
    <header
      className={cn(
        'sticky top-0 z-20 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow] duration-200',
        scrolled ? 'bg-surface shadow-topbar' : 'bg-transparent',
      )}
    >
      <div className="flex h-topbar items-center gap-2 px-3">
        {isHome ? (
          <Link
            to="/"
            className="-ml-1 flex min-w-0 items-center gap-2.5 rounded-full py-1 pr-2 pl-1"
            aria-label={`${APP_NAME}, trang chủ`}
          >
            <Logo className="size-9 shrink-0" />
            <span className="truncate text-xl font-bold tracking-[-0.01em] text-brand-900">
              {APP_NAME}
            </span>
          </Link>
        ) : (
          <>
            {showBack && (
              <button
                type="button"
                onClick={goBack}
                aria-label="Quay lại"
                className={cn(
                  'grid size-11 shrink-0 place-items-center rounded-full text-ink',
                  'transition-[background-color,scale] duration-150 active:scale-[0.94]',
                  scrolled ? 'hover:bg-brand-50' : 'bg-surface/85 shadow-card hover:bg-surface',
                )}
              >
                <ArrowLeftIcon aria-hidden className="size-6" weight="bold" />
              </button>
            )}
            <h1
              className={cn(
                'min-w-0 flex-1 truncate text-xl font-bold tracking-[-0.01em] text-brand-900',
                !showBack && 'pl-1',
              )}
            >
              {title}
            </h1>
          </>
        )}

        {!bare && (
          <div
            className={cn(
              'ml-auto flex h-10 shrink-0 items-center rounded-full px-0.5 text-ink',
              'transition-[background-color,box-shadow] duration-200',
              scrolled ? 'bg-ground' : 'bg-surface/85 shadow-card',
            )}
          >
            <Link
              to="/about"
              aria-label="Hỗ trợ và thông tin ứng dụng"
              className="grid size-10 place-items-center rounded-full transition-[background-color] duration-150 hover:bg-brand-50"
            >
              <HeadsetIcon aria-hidden className="size-[1.375rem]" />
            </Link>
            {!isHome && (
              <>
                <span aria-hidden className="h-5 w-px bg-hairline" />
                <Link
                  to="/"
                  aria-label="Về trang chủ"
                  className="grid size-10 place-items-center rounded-full transition-[background-color] duration-150 hover:bg-brand-50"
                >
                  <HouseIcon aria-hidden className="size-[1.375rem]" />
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
