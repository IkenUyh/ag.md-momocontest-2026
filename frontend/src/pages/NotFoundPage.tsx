import { HouseIcon, MapTrifoldIcon } from '@phosphor-icons/react'
import { HERO_OVERLAP, PageHero } from '../components/layout/PageHero'
import { ButtonLink } from '../components/ui/Button'

export default function NotFoundPage() {
  return (
    <div className="flex flex-col">
      <PageHero label="Không tìm thấy trang" />
      <div className={`${HERO_OVERLAP} px-4`}>
        <div className="flex flex-col items-center gap-4 rounded-[24px] bg-surface px-5 py-8 text-center shadow-raised">
          <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand-strong">
            <MapTrifoldIcon aria-hidden className="size-7" weight="duotone" />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-bold text-brand-900">Không có trang này</h2>
            <p className="text-ink-muted">Bạn quay lại trang chủ nhé.</p>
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
    </div>
  )
}
