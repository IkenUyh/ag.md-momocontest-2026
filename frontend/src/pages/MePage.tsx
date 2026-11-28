import {
  CaretRightIcon,
  CompassIcon,
  FileMagnifyingGlassIcon,
  FilmStripIcon,
  InfoIcon,
  LifebuoyIcon,
  ReceiptIcon,
  SealCheckIcon,
  ShieldCheckIcon,
  ShieldWarningIcon,
  UserIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useDemoTour } from '../components/tour/tourContext'
import { ServiceTile, type ServiceTileProps } from '../components/ui/ServiceTile'

const ME_GRID: ServiceTileProps[] = [
  {
    to: '/an-tam',
    label: 'Chống lừa đảo',
    Icon: ShieldCheckIcon,
    iconClassName: 'text-brand',
    badge: 'Mới',
  },
  {
    to: '/cases',
    label: 'Hồ sơ nghi vấn',
    Icon: FileMagnifyingGlassIcon,
    iconClassName: 'text-ai',
  },
  {
    to: '/transactions',
    label: 'Lịch sử giao dịch',
    Icon: ReceiptIcon,
    iconClassName: 'text-info',
  },
  {
    to: '/about',
    label: 'Thông tin ứng dụng',
    Icon: InfoIcon,
    iconClassName: 'text-ink-muted',
  },
]

export default function MePage() {
  const { startTour } = useDemoTour()

  return (
    <div className="flex flex-col gap-4 px-4 pt-2">
      {/* Thẻ Người dùng demo có tích xanh */}
      <section
        aria-label="Thông tin tài khoản demo"
        className="flex items-center gap-3.5 rounded-[20px] bg-surface p-4 shadow-card"
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
          <UserIcon aria-hidden className="size-7" weight="duotone" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-lg font-bold text-brand-900">Người dùng demo</h2>
            <SealCheckIcon
              aria-label="Tài khoản demo"
              className="size-5 shrink-0 text-safe"
              weight="fill"
            />
          </div>
          <p className="text-md text-ink-muted">Ví giả lập, không cần đăng nhập</p>
        </div>
      </section>

      {/* Lưới 4 ô */}
      <nav aria-label="Lối tắt tài khoản">
        <ul className="grid grid-cols-4 gap-1.5">
          {ME_GRID.map((item) => (
            <li key={item.to}>
              <ServiceTile {...item} />
            </li>
          ))}
        </ul>
      </nav>

      {/* Hỗ trợ và công cụ xem thử */}
      <section
        aria-labelledby="ho-tro-khac"
        className="overflow-hidden rounded-[20px] bg-surface shadow-card"
      >
        <h2 id="ho-tro-khac" className="px-4 pt-4 pb-1 text-base font-bold text-brand-900">
          Hỗ trợ và xem thử
        </h2>

        <ul className="divide-y divide-hairline">
          <li>
            <button
              type="button"
              onClick={startTour}
              className="flex min-h-13 w-full items-center gap-3 px-4 py-3 text-left transition-[background-color] duration-150 hover:bg-brand-50/60"
            >
              <CompassIcon aria-hidden className="size-5 shrink-0 text-brand" weight="duotone" />
              <span className="flex-1 text-base font-medium text-ink">Hướng dẫn dùng thử 4 bước</span>
              <CaretRightIcon aria-hidden className="size-4 shrink-0 text-ink-muted" weight="bold" />
            </button>
          </li>

          <li>
            <Link
              to="/help"
              className="flex min-h-13 items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-brand-50/60"
            >
              <ShieldWarningIcon
                aria-hidden
                className="size-5 shrink-0 text-danger"
                weight="duotone"
              />
              <span className="flex-1 text-base font-medium text-ink">Tôi vừa bị lừa (Giờ vàng)</span>
              <CaretRightIcon aria-hidden className="size-4 shrink-0 text-ink-muted" weight="bold" />
            </Link>
          </li>

          <li>
            <Link
              to="/tai-hien"
              className="flex min-h-13 items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-brand-50/60"
            >
              <FilmStripIcon aria-hidden className="size-5 shrink-0 text-info" weight="duotone" />
              <span className="flex-1 text-base font-medium text-ink">Tái hiện vụ thật</span>
              <CaretRightIcon aria-hidden className="size-4 shrink-0 text-ink-muted" weight="bold" />
            </Link>
          </li>

          <li>
            <Link
              to="/ops"
              className="flex min-h-13 items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-brand-50/60"
            >
              <LifebuoyIcon aria-hidden className="size-5 shrink-0 text-ai" weight="duotone" />
              <span className="flex-1 text-base font-medium text-ink">
                Đội vận hành chống gian lận
              </span>
              <CaretRightIcon aria-hidden className="size-4 shrink-0 text-ink-muted" weight="bold" />
            </Link>
          </li>
        </ul>
      </section>
    </div>
  )
}
