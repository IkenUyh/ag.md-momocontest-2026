import { useEffect, useState } from 'react'
import { useNavigation } from 'react-router-dom'
import { Logo } from '../components/layout/Logo'
import { APP_NAME, APP_TAGLINE } from '../config'
import { cn } from '../lib/cn'
import type { RouteHandle } from './routeHandle'
import { metaForPath } from './routeMeta'

/** Sóng hồng nhạt hai lớp ở đáy màn chờ */
function Waves() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 360 120"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full"
    >
      <path
        d="M0 46c58-22 118-24 180-8s122 18 180-6v88H0z"
        fill="var(--color-brand-100)"
        opacity="0.55"
      />
      <path d="M0 70c64-20 124-18 186-2s116 14 174-4v56H0z" fill="var(--color-brand-100)" />
    </svg>
  )
}

/** Nội dung màn chờ: biểu tượng, tên chức năng, một dòng mô tả, thanh tiến trình hồng. */
export function SplashContent({ meta }: { meta: RouteHandle | null }) {
  const Icon = meta?.icon
  const title = meta?.title ?? APP_NAME
  const tagline = meta ? meta.tagline : APP_TAGLINE
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 pb-24"
    >
      <span className="grid size-20 place-items-center rounded-2xl bg-surface text-brand shadow-raised">
        {Icon ? (
          <Icon aria-hidden className="size-11" weight="duotone" />
        ) : (
          <Logo className="size-12" />
        )}
      </span>
      <p
        className={cn(
          'mt-5 text-xl font-bold tracking-[-0.01em] text-brand-900',
          !meta && 'whitespace-nowrap',
        )}
      >
        {title}
      </p>
      {tagline && <p className="mt-1 max-w-[34ch] text-center text-md text-ink-muted">{tagline}</p>}
      <span aria-hidden className="mt-5 block h-1.5 w-40 overflow-hidden rounded-full bg-brand-100">
        <span className="animate-progress block h-full w-1/2 origin-left rounded-full bg-brand" />
      </span>
      <span className="sr-only">Đang mở {title}</span>
      <Waves />
    </div>
  )
}

/*
  Màn chờ khi chuyển sang một trang mà mã của trang đó chưa tải xong.
  Chỉ hiện nếu chờ quá 180ms, để mạng nhanh không bị nháy.
*/
export function RouteSplash({ withNav }: { withNav: boolean }) {
  const navigation = useNavigation()
  const target = navigation.state === 'loading' ? navigation.location.pathname : null
  const [shownFor, setShownFor] = useState<string | null>(null)

  useEffect(() => {
    if (!target) return
    const timer = window.setTimeout(() => setShownFor(target), 180)
    return () => window.clearTimeout(timer)
  }, [target])

  if (!target || shownFor !== target) return null

  return (
    <div
      className={cn(
        'animate-splash-in fixed inset-x-0 top-0 z-30 mx-auto flex max-w-app flex-col bg-ground',
        withNav ? 'bottom-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom))]' : 'bottom-0',
      )}
    >
      <SplashContent meta={metaForPath(target)} />
    </div>
  )
}
