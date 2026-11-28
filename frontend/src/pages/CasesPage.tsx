import { useEffect, useState } from 'react'
import { CheckCircleIcon, FileMagnifyingGlassIcon, PlusIcon } from '@phosphor-icons/react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useCases } from '../api/queries'
import { CaseCard } from '../components/cases/CaseCard'
import { NewCaseForm } from '../components/cases/NewCaseForm'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorState } from '../components/ui/ErrorState'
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
  const [deletedTitle] = useState<string | null>(stateTitle)

  useEffect(() => {
    if (stateTitle) {
      void navigate(location.pathname, { replace: true, state: null })
    }
  }, [stateTitle, location.pathname, navigate])

  const mine = data?.items.filter((c) => !c.is_demo) ?? []
  const demos = data?.items.filter((c) => c.is_demo) ?? []

  return (
    <div className="flex flex-col gap-5 px-4 pt-4">
      {deletedTitle && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-safe-soft px-4 py-3 font-medium text-safe"
        >
          <CheckCircleIcon aria-hidden className="size-6 shrink-0" weight="fill" />
          Đã xóa hồ sơ “{deletedTitle}”.
        </p>
      )}
      <p className="text-ink-muted">
        Mỗi hồ sơ dành cho một người lạ. Bạn thêm dần ảnh chụp chat, tin nhắn hay đường link, AI sẽ
        đọc và cho biết người đó có đang lừa bạn không.
      </p>

      {creating ? (
        <NewCaseForm onCancel={closeCreateForm} />
      ) : (
        <Button
          size="lg"
          block
          onClick={() => setCreatingManual(true)}
          icon={<PlusIcon aria-hidden className="size-6" weight="bold" />}
        >
          Mở hồ sơ mới
        </Button>
      )}

      {isPending ? (
        <SkeletonList count={3} label="Đang tải danh sách hồ sơ" />
      ) : isError ? (
        <ErrorState message={error.message} onRetry={() => refetch()} retrying={isRefetching} />
      ) : (
        <>
          <section aria-labelledby="ho-so-cua-ban" className="flex flex-col gap-3">
            <h2 id="ho-so-cua-ban" className="text-lg font-semibold text-brand-900">
              Hồ sơ của bạn
            </h2>
            {mine.length === 0 ? (
              <EmptyState
                icon={FileMagnifyingGlassIcon}
                title="Bạn chưa mở hồ sơ nào"
                description="Khi có người lạ nhắn tin hỏi tiền, đòi chuyển khoản hay gửi link, hãy mở một hồ sơ để kiểm tra."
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
                <h2 id="ho-so-mau" className="text-lg font-semibold text-brand-900">
                  Hồ sơ mẫu
                </h2>
                <p className="text-md text-ink-muted">
                  Các vụ lừa dựng sẵn bằng dữ liệu giả để bạn xem AI làm việc ra sao.
                </p>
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
  )
}
