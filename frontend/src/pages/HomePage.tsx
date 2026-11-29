import { useEffect, useState } from 'react'
import {
  ArrowsLeftRightIcon,
  BellIcon,
  CaretRightIcon,
  CompassIcon,
  EyeIcon,
  EyeSlashIcon,
  FileMagnifyingGlassIcon,
  FilmStripIcon,
  InfoIcon,
  MagnifyingGlassIcon,
  ReceiptIcon,
  ScanIcon,
  ShieldCheckIcon,
  ShieldWarningIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useDemoTour } from '../components/tour/tourContext'
import { Button, ButtonLink } from '../components/ui/Button'
import { NotificationToast } from '../components/ui/NotificationToast'
import { ServiceTile, type ServiceTileProps } from '../components/ui/ServiceTile'
import { DEMO_BALANCE, DEMO_CASE_ID } from '../config'
import { formatVnd } from '../lib/format'
import {
  dismissPredictionNotice,
  readDismissedPredictions,
  useConfirmedPrediction,
} from '../lib/useConfirmedPrediction'

const QUICK_ROW: ServiceTileProps[] = [
  { to: '/transfer', label: 'Chuyển tiền', Icon: ArrowsLeftRightIcon, iconClassName: 'text-brand' },
  { to: '/scan', label: 'Quét QR', Icon: ScanIcon, iconClassName: 'text-brand' },
  { to: '/cases', label: 'Hồ sơ', Icon: FileMagnifyingGlassIcon, iconClassName: 'text-ai' },
  { to: '/help', label: 'Tôi vừa bị lừa', Icon: ShieldWarningIcon, iconClassName: 'text-danger' },
]

const SERVICES_GRID: ServiceTileProps[] = [
  { to: '/transfer', label: 'Chuyển tiền', Icon: ArrowsLeftRightIcon, iconClassName: 'text-brand' },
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
  { to: '/help', label: 'Tôi vừa bị lừa', Icon: ShieldWarningIcon, iconClassName: 'text-danger' },
  { to: '/tai-hien', label: 'Tái hiện vụ thật', Icon: FilmStripIcon, iconClassName: 'text-info' },
  { to: '/lookup', label: 'Tra cứu', Icon: MagnifyingGlassIcon, iconClassName: 'text-brand' },
  {
    to: '/transactions',
    label: 'Lịch sử giao dịch',
    Icon: ReceiptIcon,
    iconClassName: 'text-info',
  },
  { to: '/about', label: 'Thông tin ứng dụng', Icon: InfoIcon, iconClassName: 'text-ink-muted' },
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
    <div className="flex flex-col gap-4 px-4 pt-1">
      {/* Thanh tìm kiếm dạng viên thuốc + nút chuông */}
      <div className="flex items-center gap-2.5">
        <Link
          to="/lookup"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface/95 px-3.5 text-md text-ink-muted shadow-card transition-[background-color,scale] duration-150 hover:bg-surface active:scale-[0.98]"
        >
          <MagnifyingGlassIcon aria-hidden className="size-5 shrink-0 text-brand" weight="bold" />
          <span className="truncate">Tra cứu SĐT, STK, link</span>
        </Link>

        <button
          type="button"
          onClick={handleBellClick}
          aria-label={
            confirmedAlert ? 'Thông báo mới từ hồ sơ của bạn' : 'Thông báo (chưa có thông báo mới)'
          }
          className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface/95 text-brand-900 shadow-card transition-[background-color,scale] duration-150 hover:bg-surface active:scale-[0.96]"
        >
          <BellIcon aria-hidden className="size-5" weight="regular" />
          <span
            className="t-badge top-1.5 right-1.5"
            data-open={confirmedAlert ? 'true' : 'false'}
            aria-hidden
          >
            <span className="t-badge-dot size-2.5 rounded-full bg-brand ring-2 ring-surface" />
          </span>
        </button>
      </div>

      {/* Hàng 4 nút nhanh */}
      <nav aria-label="Tác vụ nhanh">
        <ul className="grid grid-cols-4 gap-1.5">
          {QUICK_ROW.map((item) => (
            <li key={item.to}>
              <ServiceTile
                {...item}
                tileClassName="bg-surface/95"
                labelClassName="font-semibold text-brand-900"
              />
            </li>
          ))}
        </ul>
      </nav>

      {/* Thẻ số dư ví demo */}
      <section aria-label="Số dư ví" className="rounded-[20px] bg-surface p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-strong">
              Ví demo
            </span>
            <span className="text-xs text-ink-muted">Tiền giả lập</span>
          </div>
          <Link
            to="/transactions"
            className="inline-flex min-h-11 items-center gap-0.5 text-xs font-semibold text-info hover:underline"
          >
            Lịch sử
            <CaretRightIcon aria-hidden className="size-3.5" weight="bold" />
          </Link>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-2xl font-bold text-brand-900 tabular-nums">
            {hidden ? '••••••••' : formatVnd(DEMO_BALANCE)}
          </p>
          <button
            type="button"
            onClick={() => setHidden((h) => !h)}
            aria-pressed={hidden}
            aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'}
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
          >
            {hidden ? (
              <EyeSlashIcon aria-hidden className="size-6" />
            ) : (
              <EyeIcon aria-hidden className="size-6" />
            )}
          </button>
        </div>
      </section>

      {/* Lưới dịch vụ 4 cột */}
      <section aria-labelledby="tien-ich-vi" className="flex flex-col gap-2.5 pt-1">
        <h2 id="tien-ich-vi" className="text-lg font-bold text-brand-900">
          Tiện ích
        </h2>
        <ul className="grid grid-cols-4 gap-x-1.5 gap-y-2.5">
          {SERVICES_GRID.map((item) => (
            <li key={`${item.to}-${item.label}`}>
              <ServiceTile {...item} />
            </li>
          ))}
        </ul>
      </section>

      {/* Khối trải nghiệm mẫu và hướng dẫn 4 bước */}
      <section
        aria-labelledby="trai-nghiem-nhanh"
        className="rounded-[20px] bg-surface p-4 shadow-card"
      >
        <h2 id="trai-nghiem-nhanh" className="text-base font-bold text-brand-900">
          Trải nghiệm nhanh
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Dữ liệu mô phỏng dùng tên và số giả để bạn thử các lớp bảo vệ.
        </p>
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
        Đội vận hành chống gian lận?{' '}
        <Link
          to="/ops"
          className="inline-flex min-h-11 items-center font-semibold text-info underline underline-offset-4"
        >
          Xem danh sách hồ sơ
        </Link>
      </p>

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
        title="Chưa có thông báo mới từ hồ sơ của bạn"
        description="Khi bằng chứng mới khớp với bước AI đã dự đoán trước đó, thông báo sẽ hiện ở đây."
        onDismiss={() => setEmptyBellOpen(false)}
        withNav
      />
    </div>
  )
}
