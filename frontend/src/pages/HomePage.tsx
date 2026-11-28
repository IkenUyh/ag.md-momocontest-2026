import { useState } from 'react'
import {
  ArrowRightIcon,
  ArrowsLeftRightIcon,
  CaretRightIcon,
  CompassIcon,
  EyeIcon,
  EyeSlashIcon,
  FileMagnifyingGlassIcon,
  LightbulbIcon,
  ShieldWarningIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { CaseCheckArt } from '../components/home/CaseCheckArt'
import { QuickActions, type QuickAction } from '../components/home/QuickActions'
import { useDemoTour } from '../components/tour/tourContext'
import { Button } from '../components/ui/Button'
import { DEMO_BALANCE, DEMO_CASE_ID } from '../config'
import { formatVnd } from '../lib/format'

const ACTIONS: QuickAction[] = [
  { to: '/transfer', label: 'Chuyển tiền', Icon: ArrowsLeftRightIcon, tone: 'green' },
  { to: '/cases', label: 'Hồ sơ nghi vấn', Icon: FileMagnifyingGlassIcon, tone: 'deep' },
  { to: '/help', label: 'Tôi vừa bị lừa', Icon: ShieldWarningIcon, tone: 'red' },
]

export default function HomePage() {
  const [hidden, setHidden] = useState(false)
  const { startTour } = useDemoTour()

  return (
    <div className="flex flex-col">
      {/* Đầu trang: chuyển từ xanh đậm (nối liền thanh trên) sang xanh thương hiệu */}
      <section className="on-dark relative overflow-hidden bg-[linear-gradient(180deg,var(--color-brand-strong),var(--color-brand))] px-4 pt-1 pb-20 text-on-brand">
        <span
          aria-hidden
          className="absolute -right-20 -bottom-32 size-72 rounded-full bg-brand-400 opacity-25"
        />
        <span
          aria-hidden
          className="absolute -right-6 -bottom-14 size-36 rounded-full bg-brand-300 opacity-20"
        />
        <p className="relative text-md text-brand-50">Xin chào,</p>
        <p className="relative text-xl font-semibold">Chúc bạn một ngày an tâm</p>
      </section>

      {/* Thẻ số dư đè lên đầu trang */}
      <div className="relative z-10 -mt-16 px-4">
        <section aria-label="Số dư" className="overflow-hidden rounded-xl bg-surface shadow-raised">
          <div className="p-4 pb-3">
            <p className="text-md text-ink-muted">Số dư ví (tiền giả lập)</p>
            <div className="flex items-center gap-1">
              <p className="text-2xl font-semibold text-brand-900 tabular-nums">
                {hidden ? '******' : formatVnd(DEMO_BALANCE)}
              </p>
              <button
                type="button"
                onClick={() => setHidden((h) => !h)}
                aria-pressed={hidden}
                aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'}
                className="grid size-12 place-items-center rounded-full text-ink-muted transition-[background-color] duration-150 hover:bg-brand-50"
              >
                {hidden ? (
                  <EyeSlashIcon aria-hidden className="size-6" />
                ) : (
                  <EyeIcon aria-hidden className="size-6" />
                )}
              </button>
            </div>
          </div>
          <div className="border-t border-brand-100 bg-brand-50/60 px-3 pt-2 pb-3">
            <QuickActions items={ACTIONS} />
          </div>
        </section>
      </div>

      <div className="px-4 pt-4">
        <Button
          variant="secondary"
          block
          onClick={startTour}
          icon={<CompassIcon aria-hidden className="size-5" weight="bold" />}
        >
          Xem cách dùng
        </Button>
      </div>

      <section aria-labelledby="chong-lua-dao" className="flex flex-col gap-3 px-4 pt-6">
        <h2 id="chong-lua-dao" className="text-lg font-semibold text-brand-900">
          Chống lừa đảo
        </h2>

        <Link
          to="/cases"
          className="group relative flex min-h-40 overflow-hidden rounded-xl bg-[linear-gradient(135deg,var(--color-brand-50),var(--color-brand-200))] p-4 shadow-card transition-[scale] duration-150 active:scale-[0.98]"
        >
          <div className="relative z-10 flex max-w-[64%] flex-col items-start gap-1">
            <span className="text-lg font-semibold text-brand-800">Hồ sơ nghi vấn</span>
            <span className="text-md text-brand-900">
              Đang nói chuyện với người lạ? Kiểm tra trước khi tin.
            </span>
            <span className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-800 pr-3.5 pl-4 text-md font-semibold text-on-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_4px_10px_-3px_var(--color-brand-900)] transition-[background-color] duration-150 group-hover:bg-brand-900">
              Kiểm tra ngay
              <ArrowRightIcon
                aria-hidden
                className="size-5 transition-[translate] duration-150 group-hover:translate-x-0.5"
                weight="bold"
              />
            </span>
          </div>
          <CaseCheckArt className="absolute -right-1 -bottom-1 w-[38%] max-w-36" />
        </Link>

        <p className="-mt-1 text-center text-md text-ink-muted">
          Chưa có gì để kiểm tra?{' '}
          <Link
            to={`/cases/${DEMO_CASE_ID}`}
            className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline underline-offset-4"
          >
            Xem hồ sơ mẫu
          </Link>
        </p>

        <Link
          to="/help"
          className="on-dark relative flex items-center gap-3 overflow-hidden rounded-xl bg-[linear-gradient(135deg,var(--color-danger),var(--color-danger-strong))] p-4 text-on-danger shadow-[0_8px_20px_-8px_var(--color-danger)] transition-[scale] duration-150 active:scale-[0.98]"
        >
          <span className="relative grid size-13 shrink-0 place-items-center rounded-2xl bg-white text-danger shadow-[0_4px_10px_-2px_rgb(0_0_0/0.2)]">
            <ShieldWarningIcon aria-hidden className="size-8" weight="duotone" />
          </span>
          <span className="relative flex min-w-0 flex-1 flex-col">
            <span className="text-lg font-semibold">Tôi vừa bị lừa</span>
            <span className="text-md text-white/90">
              Những việc cần làm ngay, theo đúng thứ tự.
            </span>
          </span>
          <CaretRightIcon aria-hidden className="size-6 shrink-0" weight="bold" />
        </Link>

        {/* Mẹo an toàn: khối xanh đậm làm điểm nhấn cuối trang */}
        <aside className="on-dark flex gap-3 rounded-xl bg-brand-900 p-4 text-on-brand">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-800 text-brand-300">
            <LightbulbIcon aria-hidden className="size-6" weight="duotone" />
          </span>
          <div className="flex flex-col gap-0.5">
            <p className="font-semibold text-brand-200">Mẹo an toàn</p>
            <p className="text-md text-brand-50">
              Công an, tòa án không bao giờ yêu cầu bạn chuyển tiền qua điện thoại hay mạng xã hội.
            </p>
          </div>
        </aside>
      </section>

      <p className="px-4 pt-6 text-center text-md text-ink-muted">
        Xem ag.md chạy trên vụ có thật:{' '}
        <Link
          to="/tai-hien"
          className="inline-flex min-h-12 items-center font-medium text-brand-strong underline underline-offset-4"
        >
          Tái hiện vụ thật
        </Link>
      </p>
      <p className="px-4 text-center text-md text-ink-muted">
        Đội vận hành chống gian lận?{' '}
        <Link
          to="/ops"
          className="inline-flex min-h-12 items-center font-medium text-brand-strong underline underline-offset-4"
        >
          Xem danh sách hồ sơ
        </Link>
      </p>
    </div>
  )
}
