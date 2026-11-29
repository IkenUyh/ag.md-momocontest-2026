import { HouseIcon, MapTrifoldIcon } from '@phosphor-icons/react'
import { ButtonLink } from '../components/ui/Button'

export default function NotFoundPage() {
  return (
    <div className="px-4 pt-6">
      <div className="flex flex-col items-center gap-4 rounded-[20px] bg-surface px-5 py-8 text-center shadow-card">
        <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand-strong">
          <MapTrifoldIcon aria-hidden className="size-7" weight="duotone" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold text-brand-900">Không có trang này</h2>
          <p className="text-ink-muted">
            Đường dẫn này không có trong ví. Bạn quay lại trang chủ nhé.
          </p>
        </div>
        <ButtonLink
          to="/"
          variant="primary"
          icon={<HouseIcon aria-hidden className="size-5" weight="bold" />}
        >
          Về trang chủ
        </ButtonLink>
      </div>
    </div>
  )
}
