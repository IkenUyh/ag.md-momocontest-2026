import type { ReactNode } from 'react'
import { SparkleIcon } from '@phosphor-icons/react'
import { useRouteHandle } from '../../layouts/routeHandle'
import { cn } from '../../lib/cn'

type PageHeroProps = {
  children?: ReactNode
  /** id của tiêu đề trong dải, để section có tên cho trình đọc màn hình */
  labelledBy?: string
  /** aria-label khi dải không có tiêu đề riêng */
  label?: string
  className?: string
}

/*
  Dải đầu trang gradient đậm, cao khoảng 180 đến 220px tính cả thanh trên.
  Kéo lên nằm dưới thanh trên trong suốt. Màu lấy theo tone của route (index.css, .page-hero).
  Thẻ trắng đầu tiên của trang đặt ngay sau dải với class HERO_OVERLAP để đè lên mép dưới.
*/
export function PageHero({ children, labelledBy, label, className }: PageHeroProps) {
  const { tone } = useRouteHandle()
  return (
    <section
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      data-hero={tone ?? 'home'}
      className={cn(
        'page-hero on-dark -mt-[calc(var(--spacing-topbar)+env(safe-area-inset-top))] flex min-h-[184px] flex-col items-start gap-1.5 rounded-b-[28px] px-4',
        'pt-[calc(var(--spacing-topbar)+env(safe-area-inset-top)+0.25rem)] pb-14',
        className,
      )}
    >
      {children}
    </section>
  )
}

/** Thẻ trắng đầu tiên kéo lên đè lên mép dưới dải đầu trang */
export const HERO_OVERLAP = 'relative z-10 -mt-10'

/** Chip "Bảo mật bởi AI" trong suốt viền trắng mờ */
export function HeroChip({ children = 'Bảo mật bởi AI' }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/14 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/30">
      {children}
      <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
    </span>
  )
}

/** Tiêu đề trong dải. script là phần chữ viết tay hồng nhạt ở cuối */
export function HeroTitle({
  id,
  children,
  script,
}: {
  id?: string
  children: ReactNode
  script?: string
}) {
  return (
    <h2 id={id} className="text-xl leading-snug font-bold text-pretty text-white">
      {children}
      {script && (
        <span className="block font-script text-2xl leading-[1.15] font-bold text-hero-script">
          {script}
        </span>
      )}
    </h2>
  )
}

/** Một dòng mô tả trong dải, tối đa khoảng 50 ký tự */
export function HeroText({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-md text-white', className)}>{children}</p>
}
