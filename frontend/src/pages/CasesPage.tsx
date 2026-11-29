import { useEffect, useState } from 'react'
import { FileMagnifyingGlassIcon, PlusIcon } from '@phosphor-icons/react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useCases } from '../api/queries'
import { CaseCard } from '../components/cases/CaseCard'
import { NewCaseForm } from '../components/cases/NewCaseForm'
import {
  HERO_OVERLAP,
  HeroChip,
  HeroText,
  HeroTitle,
  PageHero,
} from '../components/layout/PageHero'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorState } from '../components/ui/ErrorState'
import { NotificationToast } from '../components/ui/NotificationToast'
import { SkeletonList } from '../components/ui/Skeleton'

export default function CasesPage() {
  const { data, isPending, isError, error, refetch, isRefetching } = useCases()
  const [searchParams, setSearchParams] = useSearchParams()
  const openFromQuery = searchParams.get('new') === '1'
  const [creatingManual, setCreatingManual] = useState(false)
  const creating = openFromQuery || creatingManual
  const location = useLocation()
  const navigate = useNavigate()

  function closeCreateForm() {
    setCreatingManual(false)
    if (openFromQuery) {
      setSearchParams({}, { replace: true })
    }
  }
  const stateTitle =
    typeof location.state === 'object' &&
    location.state !== null &&
    'deletedTitle' in location.state &&
    typeof (location.state as { deletedTitle?: unknown }).deletedTitle === 'string'
      ? (location.state as { deletedTitle: string }).deletedTitle
      : null
  const [deletedTitle, setDeletedTitle] = useState<string | null>(stateTitle)

  useEffect(() => {
    if (stateTitle) {
      void navigate(location.pathname, { replace: true, state: null })
    }
  }, [stateTitle, location.pathname, navigate])

  const mine = data?.items.filter((c) => !c.is_demo) ?? []
  const demos = data?.items.filter((c) => c.is_demo) ?? []

  return (
    <div className="flex flex-col pb-2">
      <PageHero labelledBy="cases-hero-title">
        <HeroChip />
        <HeroTitle id="cases-hero-title">Người lạ có đang lừa bạn?</HeroTitle>
        <HeroText>Mỗi hồ sơ dành cho một người lạ.</HeroText>
      </PageHero>

      <div className="flex flex-col gap-5 px-4">
        <NotificationToast
          open={Boolean(deletedTitle)}
          title={deletedTitle ? `Đã xóa hồ sơ “${deletedTitle}”` : ''}
          onDismiss={() => setDeletedTitle(null)}
          withNav
        />

        <section
          aria-label="Mở hồ sơ mới"
          className={`${HERO_OVERLAP} flex flex-col gap-3 rounded-[24px] bg-surface p-4 shadow-raised`}
        >
          <p className="text-md text-ink-muted">Gửi ảnh chat hay link để AI đọc giúp.</p>
          {!creating && (
            <Button
              size="lg"
              block
              onClick={() => setCreatingManual(true)}
              icon={<PlusIcon aria-hidden className="size-5" weight="bold" />}
            >
              Mở hồ sơ mới
            </Button>
          )}
        </section>

        {creating && <NewCaseForm onCancel={closeCreateForm} />}

        {isPending ? (
          <SkeletonList count={3} label="Đang tải danh sách hồ sơ" />
        ) : isError ? (
          <ErrorState message={error.message} onRetry={() => refetch()} retrying={isRefetching} />
        ) : (
          <>
            <section aria-labelledby="ho-so-cua-ban" className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="ho-so-cua-ban" className="text-lg font-bold text-brand-900">
                  Hồ sơ của bạn
                </h2>
                {mine.length > 0 && (
                  <span className="text-xs font-medium text-ink-muted tabular-nums">
                    {mine.length} hồ sơ
                  </span>
                )}
              </div>
              {mine.length === 0 ? (
                <EmptyState
                  icon={FileMagnifyingGlassIcon}
                  title="Bạn chưa mở hồ sơ nào"
                  description="Người lạ hỏi tiền hay gửi link? Mở hồ sơ để kiểm tra."
                />
              ) : (
                <ul className="flex flex-col gap-3">
                  {mine.map((c) => (
                    <li key={c.id}>
                      <CaseCard item={c} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {demos.length > 0 && (
              <section aria-labelledby="ho-so-mau" className="flex flex-col gap-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 id="ho-so-mau" className="text-lg font-bold text-brand-900">
                      Hồ sơ mẫu
                    </h2>
                    <span className="text-xs font-medium text-ink-muted tabular-nums">
                      {demos.length} hồ sơ
                    </span>
                  </div>
                  <p className="text-md text-ink-muted">Vụ lừa dựng sẵn bằng dữ liệu giả.</p>
                </div>
                <ul className="flex flex-col gap-3">
                  {demos.map((c) => (
                    <li key={c.id}>
                      <CaseCard item={c} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
