import {
  CaretRightIcon,
  CompassIcon,
  FilmStripIcon,
  LifebuoyIcon,
  SealCheckIcon,
  ShieldWarningIcon,
  UserIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { ChongLuaDaoIcon, GiaoDichIcon, GioiThieuIcon, HoSoIcon } from '../assets/icons'
import { HERO_OVERLAP, PageHero } from '../components/layout/PageHero'
import { useDemoTour } from '../components/tour/tourContext'
import { ServiceTile, type ServiceTileProps } from '../components/ui/ServiceTile'

const ME_GRID: ServiceTileProps[] = [
  { to: '/an-tam', label: 'Chống lừa', Icon: ChongLuaDaoIcon, tint: 'pink', badge: 'Mới' },
  { to: '/cases', label: 'Hồ sơ', Icon: HoSoIcon, tint: 'violet' },
  { to: '/transactions', label: 'Giao dịch', Icon: GiaoDichIcon, tint: 'blue' },
  { to: '/about', label: 'Giới thiệu', Icon: GioiThieuIcon, tint: 'neutral' },
]

export default function MePage() {
  const { startTour } = useDemoTour()

  return (
    <div className="flex flex-col">
      {/* Người dùng demo có tích xanh, nằm trên dải đầu trang */}
      <PageHero labelledBy="nguoi-dung-demo">
        <div className="flex w-full items-center gap-3.5">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/14 text-white ring-1 ring-white/30">
            <UserIcon aria-hidden className="size-7" weight="duotone" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 id="nguoi-dung-demo" className="truncate text-lg font-bold text-white">
                Người dùng demo
              </h2>
              <SealCheckIcon
                aria-label="Tài khoản demo"
                className="size-5 shrink-0 text-white"
                weight="fill"
              />
            </div>
            <p className="text-md text-white">Ví giả lập, không cần đăng nhập</p>
          </div>
        </div>
      </PageHero>

      <div className="flex flex-col gap-5 px-4">
        {/* Thẻ trắng đè lên dải đầu trang: 4 lối tắt */}
        <nav
          aria-label="Lối tắt tài khoản"
          className={`${HERO_OVERLAP} rounded-[24px] bg-surface px-1 pt-3 pb-2 shadow-raised`}
        >
          <ul className="grid grid-cols-4">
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
            Hỗ trợ
          </h2>

          <ul className="divide-y divide-hairline">
            <li>
              <button
                type="button"
                onClick={startTour}
                className="flex min-h-13 w-full items-center gap-3 px-4 py-3 text-left transition-[background-color] duration-150 hover:bg-brand-50/60"
              >
                <CompassIcon aria-hidden className="size-5 shrink-0 text-brand" weight="duotone" />
                <span className="flex-1 text-base font-medium text-ink">Hướng dẫn 4 bước</span>
                <CaretRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-ink-muted"
                  weight="bold"
                />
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
                <span className="flex-1 text-base font-medium text-ink">Tôi vừa bị lừa</span>
                <CaretRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-ink-muted"
                  weight="bold"
                />
              </Link>
            </li>

            <li>
              <Link
                to="/tai-hien"
                className="flex min-h-13 items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-brand-50/60"
              >
                <FilmStripIcon aria-hidden className="size-5 shrink-0 text-info" weight="duotone" />
                <span className="flex-1 text-base font-medium text-ink">Vụ thật</span>
                <CaretRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-ink-muted"
                  weight="bold"
                />
              </Link>
            </li>

            <li>
              <Link
                to="/ops"
                className="flex min-h-13 items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-brand-50/60"
              >
                <LifebuoyIcon aria-hidden className="size-5 shrink-0 text-ai" weight="duotone" />
                <span className="flex-1 text-base font-medium text-ink">Đội vận hành</span>
                <CaretRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-ink-muted"
                  weight="bold"
                />
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}
