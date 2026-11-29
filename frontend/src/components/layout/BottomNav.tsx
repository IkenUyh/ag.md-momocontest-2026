import type { CSSProperties } from 'react'
import { NavLink, useMatch } from 'react-router-dom'
import {
  TabGiaoDichIcon,
  TabHoSoIcon,
  TabQuetQrIcon,
  TabToiIcon,
  TabTrangChuIcon,
} from '../../assets/icons'
import { cn } from '../../lib/cn'
import type { TileIcon } from '../ui/ServiceTile'

type NavItem = { to: string; label: string; Icon: TileIcon; end?: boolean }

const LEFT: NavItem[] = [
  { to: '/', label: 'Trang chủ', Icon: TabTrangChuIcon, end: true },
  { to: '/cases', label: 'Hồ sơ', Icon: TabHoSoIcon },
]
const RIGHT: NavItem[] = [
  { to: '/transactions', label: 'Giao dịch', Icon: TabGiaoDichIcon },
  { to: '/me', label: 'Tôi', Icon: TabToiIcon },
]

function Tab({ to, label, Icon, end }: NavItem) {
  return (
    <li className="flex">
      <NavLink
        to={to}
        end={end}
        className={({ isActive }) =>
          cn(
            'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium',
            'transition-[color] duration-150',
            isActive ? 'text-brand' : 'text-ink-muted hover:text-ink',
          )
        }
      >
        {({ isActive }) => (
          <>
            {/* Vạch hồng phía trên tab đang mở */}
            <span
              aria-hidden
              className={cn(
                'absolute top-0 h-[3px] w-9 rounded-b-full bg-brand transition-[opacity,scale] duration-200',
                isActive ? 'scale-x-100 opacity-100' : 'scale-x-50 opacity-0',
              )}
            />
            {/* Tab đang mở tô mảng nhạt hồng, tab khác chỉ còn nét */}
            <span
              style={
                {
                  '--icon-soft': isActive ? 'var(--color-brand-100)' : 'transparent',
                } as CSSProperties
              }
              className="contents"
            >
              <Icon className="size-7" />
            </span>
            <span className="max-w-full truncate">{label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

/*
  Thanh điều hướng 5 tab theo bố cục ví: nút Quét QR tròn màu hồng nổi lên ở giữa,
  nền thanh phồng lên một vòm trắng quanh nút.
*/
export function BottomNav() {
  const scanActive = useMatch('/scan') !== null

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-app [filter:drop-shadow(0_-2px_10px_rgb(61_10_36/0.08))]"
    >
      {/* Vòm trắng phồng lên ôm nút tròn, cùng nền với thanh để bóng drop-shadow đi theo cả hai */}
      <span
        aria-hidden
        className="absolute -top-7 left-1/2 size-[4.75rem] -translate-x-1/2 rounded-full bg-surface"
      />
      <div className="relative bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="grid h-navbar grid-cols-5">
          {LEFT.map((item) => (
            <Tab key={item.to} {...item} />
          ))}
          {/* Nhãn của nút tròn. Chỉ nút tròn là link, để bàn phím và trình đọc màn hình không gặp hai lần */}
          <li
            aria-hidden
            className={cn(
              'flex flex-col items-center justify-end pb-2.5 text-xs font-semibold',
              scanActive ? 'text-brand' : 'text-ink-muted',
            )}
          >
            Quét QR
          </li>
          {RIGHT.map((item) => (
            <Tab key={item.to} {...item} />
          ))}
        </ul>
      </div>

      {/* Nút tròn nằm ngoài lớp khoét để không bị cắt. Nhãn chữ nằm ở ô giữa bên dưới */}
      <NavLink
        to="/scan"
        aria-label="Quét mã QR"
        className={cn(
          'on-dark absolute -top-5 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full text-on-brand ring-4 ring-surface',
          'bg-[linear-gradient(150deg,var(--color-brand-400),var(--color-brand)_50%,var(--color-hero-home-mid))]',
          'shadow-fab transition-[scale] duration-150 active:scale-[0.96]',
        )}
      >
        <span
          style={{ '--icon-soft': 'rgb(255 255 255 / 0.2)' } as CSSProperties}
          className="contents"
        >
          <TabQuetQrIcon className="size-8" />
        </span>
      </NavLink>
    </nav>
  )
}
