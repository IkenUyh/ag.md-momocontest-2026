import { useEffect, useRef, useState } from 'react'
import { PlusIcon, TrashIcon } from '@phosphor-icons/react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useCase, useDeleteCase } from '../api/queries'
import type { Case, RiskLevel } from '../api/types'
import { AddEvidence } from '../components/cases/AddEvidence'
import { DeleteCaseDialog } from '../components/cases/DeleteCaseDialog'
import { EvidenceList } from '../components/cases/EvidenceList'
import { FlaggedSentences } from '../components/cases/FlaggedSentences'
import { LinkChecks } from '../components/cases/LinkChecks'
import { ScenarioProgress } from '../components/cases/ScenarioProgress'
import { Timeline } from '../components/cases/Timeline'
import { VerifyCard } from '../components/cases/VerifyCard'
import { SharePanel } from '../components/help/SharePanel'
import {
  HERO_OVERLAP,
  HeroChip,
  HeroText,
  HeroTitle,
  PageHero,
} from '../components/layout/PageHero'
import { CallRelativeCard } from '../components/transfer/CallRelativeCard'
import { ButtonLink } from '../components/ui/Button'
import { DemoBanner } from '../components/ui/DemoMark'
import { buttonClasses } from '../components/ui/buttonClasses'
import { ErrorState } from '../components/ui/ErrorState'
import { NotificationToast } from '../components/ui/NotificationToast'
import { RiskBadge } from '../components/ui/RiskBadge'
import { Skeleton, SkeletonList } from '../components/ui/Skeleton'
import { cn } from '../lib/cn'
import { formatDateTime } from '../lib/format'
import { CHANNEL_LABELS } from '../lib/labels'

const VERDICT_TEXT: Record<RiskLevel, string> = {
  danger: 'Người này rất có thể đang lừa bạn. Đừng chuyển tiền và đừng làm theo yêu cầu của họ.',
  check: 'Có dấu hiệu đáng ngờ. Bạn kiểm chứng lại trước khi làm theo.',
  safe: 'Chưa thấy dấu hiệu lừa đảo trong những gì bạn đã gửi. Vẫn nên cẩn thận nếu họ hỏi tiền.',
}

/** Dải đầu trang: tên hồ sơ, kênh và lúc mở */
function CaseHero({ c }: { c?: Case }) {
  return (
    <PageHero labelledBy="case-hero-title">
      <HeroChip />
      <HeroTitle id="case-hero-title">{c?.title ?? 'Hồ sơ'}</HeroTitle>
      {c && (
        <HeroText>
          <span className="tabular-nums">
            {CHANNEL_LABELS[c.channel]} · mở lúc {formatDateTime(c.created_at)}
          </span>
        </HeroText>
      )}
    </PageHero>
  )
}

function Summary({ c }: { c: Case }) {
  // Hồ sơ trợ lý tự mở lúc chuyển tiền chưa có bằng chứng nhưng đã có kịch bản và mức rủi ro
  const level = c.analysis?.risk_level ?? (c.scenario ? c.risk_level : undefined)
  return (
    <section
      aria-label="Tóm tắt hồ sơ"
      className={cn(
        HERO_OVERLAP,
        'flex flex-col gap-3 rounded-[24px] p-4 shadow-raised',
        level === 'danger'
          ? 'bg-[linear-gradient(160deg,var(--color-danger-soft),var(--color-surface)_70%)]'
          : 'bg-surface',
      )}
    >
      {level ? (
        <>
          <RiskBadge level={level} size="lg" className="self-start" />
          <p className="font-medium">{VERDICT_TEXT[level]}</p>
          {level !== 'safe' && (
            <Link
              to={`/help?case=${encodeURIComponent(c.id)}`}
              className="inline-flex min-h-11 items-center self-start font-semibold text-danger underline underline-offset-4"
            >
              Tôi đã lỡ chuyển tiền cho người này
            </Link>
          )}
        </>
      ) : (
        <p className="text-ink-muted">
          Chưa có bằng chứng. Thêm ảnh chat, tin nhắn, link hoặc mã QR người lạ gửi.
        </p>
      )}
    </section>
  )
}

function LoadingDetail() {
  return (
    <div className="flex flex-col" aria-busy>
      <CaseHero />
      <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
        <div className="flex flex-col gap-3 rounded-[24px] bg-surface p-4 shadow-raised">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <SkeletonList count={2} label="Đang tải hồ sơ" />
      </div>
    </div>
  )
}

export default function CaseDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: c, isPending, isError, error, refetch, isRefetching } = useCase(id)
  const deleteCase = useDeleteCase()
  const [justAdded, setJustAdded] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [formVisible, setFormVisible] = useState(true)
  const formRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLDivElement>(null)

  // Ẩn nút nổi "Thêm bằng chứng" khi form đã nằm trong màn hình
  useEffect(() => {
    const el = formRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setFormVisible(e.isIntersecting), {
      threshold: 0.15,
    })
    io.observe(el)
    return () => io.disconnect()
  }, [c?.id])

  if (isPending) return <LoadingDetail />

  if (isError) {
    const notFound = error instanceof ApiError && error.code === 'CASE_NOT_FOUND'
    return (
      <div className="flex flex-col">
        <CaseHero />
        <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
          <ErrorState
            title={notFound ? 'Không tìm thấy hồ sơ' : undefined}
            message={error.message}
            onRetry={notFound ? undefined : () => refetch()}
            retrying={isRefetching}
          />
          {notFound && (
            <ButtonLink to="/cases" variant="secondary" block>
              Về danh sách hồ sơ
            </ButtonLink>
          )}
        </div>
      </div>
    )
  }

  const a = c.analysis
  const activePrediction = c.predictions?.find((p) => p.status === 'pending') ?? null

  function onAdded() {
    setJustAdded(true)
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setTimeout(() => setJustAdded(false), 6000)
  }

  return (
    <div ref={topRef} className="flex scroll-mt-16 flex-col pb-4">
      <CaseHero c={c} />
      <div className="flex flex-col gap-5 px-4">
        <NotificationToast
          open={justAdded}
          title="Đã thêm bằng chứng"
          description="Kết quả bên dưới đã cập nhật."
          onDismiss={() => setJustAdded(false)}
          withNav
        />

        <Summary c={c} />

        {c.is_demo && <DemoBanner message="Hồ sơ dựng sẵn bằng tên và số giả." />}

        {c.isolation && <CallRelativeCard alert={c.isolation} />}

        {a?.analysis_source === 'fallback' && (
          <p role="status" className="rounded-[16px] bg-check-soft px-4 py-3 text-md text-check">
            Kết quả tạm, có thể kém chính xác. Bạn thử lại sau nhé.
          </p>
        )}

        {a && (
          <>
            <ScenarioProgress
              scenario={a.scenario}
              step={a.current_step}
              next={a.next_step_prediction}
              predictedAt={activePrediction?.created_at ?? null}
            />
            <FlaggedSentences items={a.flagged_sentences} />
            <VerifyCard question={a.verification_question} advice={a.advice} />
            <LinkChecks items={a.link_checks} />
            {a.risk_level !== 'safe' && (
              <ButtonLink to={`/transfer?case=${c.id}`} variant="secondary" block>
                Họ đang bảo tôi chuyển tiền
              </ButtonLink>
            )}
          </>
        )}
        {(a || c.scenario) && <SharePanel caseId={c.id} isDemo={c.is_demo} />}
        <Timeline
          items={c.timeline}
          currentStep={a?.current_step ?? null}
          predictions={c.predictions}
        />
        <EvidenceList items={c.evidence} />

        <section
          ref={formRef}
          id="them-bang-chung"
          aria-labelledby="them-bang-chung-title"
          className="flex scroll-mt-16 flex-col gap-3"
        >
          <h2 id="them-bang-chung-title" className="text-lg font-bold text-brand-900">
            {c.evidence.length ? 'Thêm bằng chứng mới' : 'Thêm bằng chứng đầu tiên'}
          </h2>
          {c.is_demo ? (
            <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card">
              <p className="text-ink-muted">Hồ sơ mẫu không thêm bằng chứng được.</p>
              <ButtonLink to="/cases" variant="secondary" block>
                Mở hồ sơ của tôi
              </ButtonLink>
            </div>
          ) : (
            <AddEvidence caseId={c.id} onAdded={onAdded} />
          )}
        </section>

        {!c.is_demo && (
          <section
            aria-labelledby="xoa-ho-so-title"
            className="flex flex-col gap-2 border-t border-hairline pt-4"
          >
            <h2 id="xoa-ho-so-title" className="sr-only">
              Xóa hồ sơ
            </h2>
            <button
              type="button"
              onClick={() => {
                deleteCase.reset()
                setConfirmDelete(true)
              }}
              className={cn(
                buttonClasses({ variant: 'ghost', block: true }),
                'bg-surface text-danger shadow-[inset_0_0_0_1.5px_var(--color-danger)] hover:bg-danger-soft',
              )}
            >
              <TrashIcon aria-hidden className="size-5" weight="bold" />
              Xóa hồ sơ
            </button>
            <DeleteCaseDialog
              open={confirmDelete}
              title={c.title}
              loading={deleteCase.isPending}
              error={deleteCase.error}
              onCancel={() => {
                if (deleteCase.isPending) return
                deleteCase.reset()
                setConfirmDelete(false)
              }}
              onConfirm={() => {
                deleteCase.mutate(c.id, {
                  onSuccess: () => {
                    setConfirmDelete(false)
                    navigate('/cases', { replace: true, state: { deletedTitle: c.title } })
                  },
                })
              }}
            />
          </section>
        )}

        {/* Nút nổi đưa người dùng xuống form khi đang đọc kết quả ở trên */}
        {!c.is_demo && !formVisible && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+2.5rem)] z-10 mx-auto flex max-w-app justify-end px-4">
            <button
              type="button"
              onClick={() =>
                formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="on-dark pointer-events-auto inline-flex min-h-13 items-center gap-2 rounded-full bg-brand pr-5 pl-4 font-semibold text-on-brand shadow-fab transition-[scale,background-color] duration-150 hover:bg-brand-strong active:scale-[0.96]"
            >
              <PlusIcon aria-hidden className="size-5" weight="bold" />
              Thêm bằng chứng
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
