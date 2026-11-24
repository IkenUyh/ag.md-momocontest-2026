import {
  ArrowsLeftRightIcon,
  FileMagnifyingGlassIcon,
  HouseSimpleIcon,
  ShieldWarningIcon,
  type Icon as PhIcon,
} from '@phosphor-icons/react'
import { NavLink } from 'react-router-dom'
import { cn } from '../../lib/cn'

type NavItem = { to: string; label: string; Icon: PhIcon; end?: boolean; urgent?: boolean }

const ITEMS: NavItem[] = [
  { to: '/', label: 'Trang chủ', Icon: HouseSimpleIcon, end: true },
  { to: '/cases', label: 'Hồ sơ', Icon: FileMagnifyingGlassIcon },
  { to: '/transfer', label: 'Chuyển tiền', Icon: ArrowsLeftRightIcon },
  { to: '/help', label: 'Bị lừa?', Icon: ShieldWarningIcon, urgent: true },
]

export function BottomNav() {
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-app bg-surface pb-[env(safe-area-inset-bottom)] shadow-bar"
    >
      <ul className="grid h-navbar grid-cols-4">
        {ITEMS.map(({ to, label, Icon, end, urgent }) => (
          <li key={to} className="flex">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-sm font-medium',
                  'transition-[color] duration-150',
                  isActive ? 'text-brand-strong' : urgent ? 'text-danger' : 'text-ink-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {/* Viên nền xanh nhạt sau biểu tượng đang mở, biểu tượng đổi sang dạng đặc */}
                  <span
                    className={cn(
                      'grid h-8 w-14 place-items-center rounded-full transition-[background-color] duration-150',
                      isActive && 'bg-brand-100',
                    )}
                  >
                    <Icon aria-hidden className="size-6" weight={isActive ? 'fill' : 'regular'} />
                  </span>
                  <span className="max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
