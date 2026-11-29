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
  /** Chữ trắng khi thanh trên nằm đè lên đầu trang màu đậm */
  onDarkTop?: boolean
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
export function TopBar({ title, showBack = false, bare = false, onDarkTop = false }: TopBarProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const scrolled = useScrolled()

  // Mở thẳng link (không có lịch sử trong app) thì quay về trang chủ
  const goBack = () => (location.key === 'default' ? navigate('/') : navigate(-1))
  const isHome = !title
  const darkSurface = onDarkTop && !scrolled

  return (
    <header
      className={cn(
        'sticky top-0 z-20 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow] duration-200',
        darkSurface && 'on-dark',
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
            <span
              className={cn(
                'truncate text-xl font-bold tracking-[-0.01em] whitespace-nowrap transition-[color] duration-200',
                darkSurface ? 'text-white' : 'text-brand-900',
              )}
            >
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
                  'grid size-11 shrink-0 place-items-center rounded-full',
                  'transition-[background-color,color,scale] duration-150 active:scale-[0.96]',
                  darkSurface
                    ? 'bg-white/18 text-white hover:bg-white/28'
                    : scrolled
                      ? 'text-ink hover:bg-brand-50'
                      : 'bg-surface/85 text-ink shadow-card hover:bg-surface',
                )}
              >
                <ArrowLeftIcon aria-hidden className="size-6" weight="bold" />
              </button>
            )}
            <h1
              className={cn(
                'min-w-0 flex-1 truncate text-lg font-bold tracking-[-0.01em] min-[390px]:text-xl',
                darkSurface ? 'text-white' : 'text-brand-900',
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
              'ml-auto flex h-11 shrink-0 items-center rounded-full px-0.5',
              'transition-[background-color,box-shadow,color] duration-200',
              darkSurface
                ? 'bg-white/18 text-white'
                : scrolled
                  ? 'bg-ground text-ink'
                  : 'bg-surface/85 text-ink shadow-card',
            )}
          >
            <Link
              to="/about"
              aria-label="Hỗ trợ và thông tin ứng dụng"
              className={cn(
                'grid size-11 place-items-center rounded-full transition-[background-color] duration-150',
                darkSurface ? 'hover:bg-white/20' : 'hover:bg-brand-50',
              )}
            >
              <HeadsetIcon aria-hidden className="size-[1.375rem]" />
            </Link>
            {!isHome && (
              <>
                <span
                  aria-hidden
                  className={cn('h-5 w-px', darkSurface ? 'bg-white/30' : 'bg-hairline')}
                />
                <Link
                  to="/"
                  aria-label="Về trang chủ"
                  className={cn(
                    'grid size-11 place-items-center rounded-full transition-[background-color] duration-150',
                    darkSurface ? 'hover:bg-white/20' : 'hover:bg-brand-50',
                  )}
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
