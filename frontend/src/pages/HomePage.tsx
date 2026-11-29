import { useEffect, useState } from 'react'
import {
  BellIcon,
  CaretRightIcon,
  CompassIcon,
  EyeIcon,
  EyeSlashIcon,
  MagnifyingGlassIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import {
  BiLuaIcon,
  ChongLuaDaoIcon,
  ChuyenTienIcon,
  GioiThieuIcon,
  HoSoIcon,
  QuetQrIcon,
  TaiHienIcon,
  TraCuuIcon,
} from '../assets/icons'
import { HERO_OVERLAP, HeroText, PageHero } from '../components/layout/PageHero'
import { useDemoTour } from '../components/tour/tourContext'
import { Button, ButtonLink } from '../components/ui/Button'
import { NotificationToast } from '../components/ui/NotificationToast'
import { ServiceTile, type ServiceTileProps } from '../components/ui/ServiceTile'
import { APP_TAGLINE, DEMO_BALANCE, DEMO_CASE_ID } from '../config'
import { formatVnd } from '../lib/format'
import {
  dismissPredictionNotice,
  readDismissedPredictions,
  useConfirmedPrediction,
} from '../lib/useConfirmedPrediction'

const QUICK_ROW: ServiceTileProps[] = [
  { to: '/transfer', label: 'Chuyển tiền', Icon: ChuyenTienIcon, tint: 'pink' },
  { to: '/scan', label: 'Quét QR', Icon: QuetQrIcon, tint: 'plum' },
  { to: '/cases', label: 'Hồ sơ', Icon: HoSoIcon, tint: 'violet' },
  { to: '/help', label: 'Bị lừa?', Icon: BiLuaIcon, tint: 'red' },
]

// Chuyển tiền, Hồ sơ, Bị lừa đã có ở hàng nút nhanh. Giao dịch đã có ở thanh dưới và link Lịch sử
const SERVICES_GRID: ServiceTileProps[] = [
  { to: '/an-tam', label: 'Chống lừa', Icon: ChongLuaDaoIcon, tint: 'pink', badge: 'Mới' },
  { to: '/lookup', label: 'Tra cứu', Icon: TraCuuIcon, tint: 'violet' },
  { to: '/tai-hien', label: 'Vụ thật', Icon: TaiHienIcon, tint: 'blue' },
  { to: '/about', label: 'Giới thiệu', Icon: GioiThieuIcon, tint: 'neutral' },
]

export default function HomePage() {
  const [hidden, setHidden] = useState(false)
  const { startTour } = useDemoTour()
  const confirmedAlert = useConfirmedPrediction()
  const [dismissedKeys, setDismissedKeys] = useState<string[]>(() => readDismissedPredictions())
  const [forceShowAlert, setForceShowAlert] = useState(false)
  const [emptyBellOpen, setEmptyBellOpen] = useState(false)

  const showPredictionToast =
    confirmedAlert !== null && (forceShowAlert || !dismissedKeys.includes(confirmedAlert.key))

  useEffect(() => {
    if (!emptyBellOpen) return
    const timer = window.setTimeout(() => setEmptyBellOpen(false), 4000)
    return () => window.clearTimeout(timer)
  }, [emptyBellOpen])

  function handleBellClick() {
    if (confirmedAlert) {
      setForceShowAlert(true)
      setEmptyBellOpen(false)
      return
    }
    setEmptyBellOpen((open) => !open)
  }

  function handleDismissPrediction() {
    if (!confirmedAlert) return
    setForceShowAlert(false)
    setDismissedKeys(dismissPredictionNotice(confirmedAlert.key))
  }

  return (
    <div className="flex flex-col">
      <PageHero label="Tra cứu nhanh và số dư ví">
        <HeroText className="-mt-1 mb-1">{APP_TAGLINE}</HeroText>
        {/* Ô tra cứu dạng viên thuốc + nút chuông */}
        <div className="flex w-full items-center gap-2.5">
          <Link
            to="/lookup"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-3.5 text-md text-ink-muted shadow-card transition-[scale] duration-150 active:scale-[0.98]"
          >
            <MagnifyingGlassIcon aria-hidden className="size-5 shrink-0 text-brand" weight="bold" />
            <span className="truncate">Tra cứu SĐT, STK, link</span>
          </Link>

          <button
            type="button"
            onClick={handleBellClick}
            aria-label={
              confirmedAlert
                ? 'Thông báo mới từ hồ sơ của bạn'
                : 'Thông báo (chưa có thông báo mới)'
            }
            className="relative grid size-11 shrink-0 place-items-center rounded-full bg-white/14 text-white ring-1 ring-white/25 transition-[background-color,scale] duration-150 hover:bg-white/22 active:scale-[0.96]"
          >
            <BellIcon aria-hidden className="size-5" weight="bold" />
            <span
              className="t-badge top-1.5 right-1.5"
              data-open={confirmedAlert ? 'true' : 'false'}
              aria-hidden
            >
              <span className="t-badge-dot size-2.5 rounded-full bg-hero-script ring-2 ring-hero-home-from" />
            </span>
          </button>
        </div>

        {/* Số dư ví demo */}
        <div className="mt-2.5 flex w-full items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs text-white">
              <span className="rounded-full bg-white/14 px-2 py-0.5 font-semibold ring-1 ring-white/30">
                Ví demo
              </span>
              Tiền giả lập
            </p>
            <div className="mt-1 flex items-center gap-1">
              {/* Giữ số dư một dòng: chữ "đ" không được rơi xuống dòng riêng ở màn 360px */}
              <p
                className="text-[1.5rem] leading-tight font-bold whitespace-nowrap text-white tabular-nums min-[390px]:text-2xl"
                aria-label="Số dư"
              >
                {hidden ? '••••••••' : formatVnd(DEMO_BALANCE)}
              </p>
              <button
                type="button"
                onClick={() => setHidden((h) => !h)}
                aria-pressed={hidden}
                aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'}
                className="grid size-11 shrink-0 place-items-center rounded-full text-white transition-[background-color,scale] duration-150 hover:bg-white/14 active:scale-[0.96]"
              >
                {hidden ? (
                  <EyeSlashIcon aria-hidden className="size-5" />
                ) : (
                  <EyeIcon aria-hidden className="size-5" />
                )}
              </button>
            </div>
          </div>
          <Link
            to="/transactions"
            className="mb-1 inline-flex min-h-11 shrink-0 items-center gap-0.5 text-sm font-semibold text-white underline-offset-4 hover:underline"
          >
            Lịch sử
            <CaretRightIcon aria-hidden className="size-3.5" weight="bold" />
          </Link>
        </div>
      </PageHero>

      <div className="flex flex-col gap-5 px-4">
        {/* Thẻ trắng đè lên mép dưới dải đầu trang: hàng 4 nút nhanh */}
        <nav
          aria-label="Tác vụ nhanh"
          className={`${HERO_OVERLAP} rounded-[24px] bg-surface px-1 pt-3 pb-2 shadow-raised`}
        >
          <ul className="grid grid-cols-4">
            {QUICK_ROW.map((item) => (
              <li key={item.to}>
                <ServiceTile {...item} />
              </li>
            ))}
          </ul>
        </nav>

        {/* Lưới tiện ích, không lặp các nút ở trên */}
        <section aria-labelledby="tien-ich-vi" className="flex flex-col gap-2.5">
          <h2 id="tien-ich-vi" className="text-lg font-bold text-brand-900">
            Tiện ích
          </h2>
          <ul className="grid grid-cols-4">
            {SERVICES_GRID.map((item) => (
              <li key={item.to}>
                <ServiceTile {...item} />
              </li>
            ))}
          </ul>
        </section>

        {/* Trải nghiệm mẫu và hướng dẫn 4 bước */}
        <section
          aria-labelledby="trai-nghiem-nhanh"
          className="rounded-[20px] bg-surface p-4 shadow-card"
        >
          <h2 id="trai-nghiem-nhanh" className="text-base font-bold text-brand-900">
            Trải nghiệm nhanh
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">Dữ liệu mô phỏng, tên và số đều giả.</p>
          <div className="mt-3 flex flex-col gap-2">
            <ButtonLink to={`/cases/${DEMO_CASE_ID}`} variant="primary" block>
              Xem hồ sơ mẫu
            </ButtonLink>
            <Button
              variant="secondary"
              block
              onClick={startTour}
              icon={<CompassIcon aria-hidden className="size-5" weight="bold" />}
            >
              Xem cách dùng
            </Button>
          </div>
        </section>

        <p className="pb-1 text-center text-xs text-ink-muted">
          Đội vận hành?{' '}
          <Link
            to="/ops"
            className="inline-flex min-h-11 items-center font-semibold text-info underline underline-offset-4"
          >
            Xem danh sách hồ sơ
          </Link>
        </p>
      </div>

      <NotificationToast
        open={showPredictionToast}
        title={
          confirmedAlert ? `Dự đoán của hồ sơ ${confirmedAlert.caseTitle} vừa thành sự thật` : ''
        }
        action={
          confirmedAlert ? { label: 'Xem hồ sơ', to: `/cases/${confirmedAlert.caseId}` } : undefined
        }
        onDismiss={handleDismissPrediction}
        withNav
      />

      <NotificationToast
        open={!showPredictionToast && emptyBellOpen}
        title="Chưa có thông báo mới"
        description="Báo ở đây khi bằng chứng mới khớp bước đã dự đoán."
        onDismiss={() => setEmptyBellOpen(false)}
        withNav
      />
    </div>
  )
}
