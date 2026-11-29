import { useMemo, type CSSProperties } from 'react'
import {
  CaretRightIcon,
  ChatsCircleIcon,
  CheckCircleIcon,
  QuestionIcon,
} from '@phosphor-icons/react'
import { Link, useParams } from 'react-router-dom'
import { useCases, useScenarios } from '../api/queries'
import { ScenarioIcon } from '../components/antam/ScenarioIcon'
import { HERO_OVERLAP, HeroTitle, PageHero } from '../components/layout/PageHero'
import { ButtonLink } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorState } from '../components/ui/ErrorState'
import { Skeleton, SkeletonList } from '../components/ui/Skeleton'
import { cn } from '../lib/cn'

/** Dải đầu trang: icon kịch bản và tên */
function ScenarioHero({ id, name }: { id: string; name?: string }) {
  return (
    <PageHero labelledBy="scenario-hero-title">
      <div className="flex w-full items-center gap-3">
        <span
          style={{ '--icon-soft': 'rgb(255 255 255 / 0.22)' } as CSSProperties}
          className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/14 text-white ring-1 ring-white/30"
        >
          <ScenarioIcon id={id} className="size-7" />
        </span>
        <HeroTitle id="scenario-hero-title">{name ?? 'Kịch bản lừa đảo'}</HeroTitle>
      </div>
    </PageHero>
  )
}

export default function ScenarioDetailPage() {
  const { id = '' } = useParams()
  const scenariosQuery = useScenarios()
  const casesQuery = useCases()

  const scenario = useMemo(
    () => scenariosQuery.data?.items.find((item) => item.id === id) ?? null,
    [scenariosQuery.data, id],
  )

  const matchedCase = useMemo(() => {
    if (!scenario) return null
    const items = casesQuery.data?.items ?? []
    const own = items.find((c) => !c.is_demo && c.scenario?.id === scenario.id && c.current_step)
    if (own) return own
    return items.find((c) => c.is_demo && c.scenario?.id === scenario.id && c.current_step) ?? null
  }, [casesQuery.data, scenario])

  if (scenariosQuery.isPending) {
    return (
      <div className="flex flex-col" aria-busy>
        <ScenarioHero id={id} />
        <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
          <div className="flex flex-col gap-3 rounded-[24px] bg-surface p-4 shadow-raised">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <SkeletonList count={3} label="Đang tải chi tiết kịch bản" />
        </div>
      </div>
    )
  }

  if (scenariosQuery.isError) {
    return (
      <div className="flex flex-col">
        <ScenarioHero id={id} />
        <div className={`${HERO_OVERLAP} px-4`}>
          <ErrorState
            message={scenariosQuery.error.message}
            onRetry={() => scenariosQuery.refetch()}
            retrying={scenariosQuery.isRefetching}
          />
        </div>
      </div>
    )
  }

  if (!scenario) {
    return (
      <div className="flex flex-col">
        <ScenarioHero id={id} />
        <div className={`${HERO_OVERLAP} px-4`}>
          <EmptyState
            icon={QuestionIcon}
            title="Không tìm thấy kịch bản này"
            description="Đường dẫn có thể chưa đúng."
            action={
              <ButtonLink to="/an-tam" variant="secondary">
                Về Chống lừa đảo
              </ButtonLink>
            }
          />
        </div>
      </div>
    )
  }

  const currentStepIndex = matchedCase?.current_step?.index ?? null

  return (
    <div className="flex flex-col pb-2">
      <ScenarioHero id={id} name={scenario.name} />
      <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
        {/* Tóm tắt kịch bản */}
        <section className="flex flex-col gap-3 rounded-[24px] bg-surface p-4 shadow-raised">
          <p className="text-base leading-relaxed text-ink">{scenario.summary}</p>

          {matchedCase && matchedCase.current_step && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-brand-50 p-3 ring-1 ring-brand-300">
              <p className="text-sm font-semibold text-brand-900 tabular-nums">
                {matchedCase.is_demo
                  ? `Hồ sơ mẫu đang ở bước ${matchedCase.current_step.index}/${matchedCase.current_step.total}`
                  : `Hồ sơ của bạn đang ở bước ${matchedCase.current_step.index}/${matchedCase.current_step.total}`}
              </p>
              <Link
                to={`/cases/${matchedCase.id}`}
                className="inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-brand-strong hover:underline"
              >
                Mở hồ sơ
                <CaretRightIcon aria-hidden className="size-4" weight="bold" />
              </Link>
            </div>
          )}
        </section>

        {/* Các bước và toàn bộ dấu hiệu */}
        <section aria-labelledby="cac-buoc-kich-ban" className="flex flex-col gap-3">
          <h2 id="cac-buoc-kich-ban" className="text-lg font-bold text-brand-900">
            Diễn biến từng bước
          </h2>

          <ol className="flex flex-col gap-3">
            {scenario.steps.map((step) => {
              const isCurrent = currentStepIndex === step.index
              return (
                <li
                  key={step.index}
                  className={cn(
                    'flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card',
                    isCurrent && 'bg-brand-50/75 ring-1.5 ring-brand',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden
                      className={cn(
                        'grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums',
                        isCurrent ? 'bg-brand text-on-brand' : 'bg-brand-soft text-brand-strong',
                      )}
                    >
                      {step.index}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-brand-900">{step.name}</h3>
                        {isCurrent && (
                          <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-on-brand">
                            Bước hiện tại
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {step.signs.length > 0 && (
                    <ul className="flex flex-col gap-1.5 pl-10 text-md text-ink">
                      {step.signs.map((sign) => (
                        <li key={sign} className="leading-snug">
                          - {sign}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ol>
        </section>

        {/* Câu hỏi tự kiểm chứng */}
        {scenario.verification_questions.length > 0 && (
          <section
            aria-labelledby="cau-hoi-kiem-chung"
            className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card"
          >
            <h2 id="cau-hoi-kiem-chung" className="text-lg font-bold text-brand-900">
              Câu hỏi tự kiểm chứng
            </h2>
            <ul className="flex flex-col gap-2 text-base text-ink">
              {scenario.verification_questions.map((q) => (
                <li key={q} className="rounded-[12px] bg-ground px-3.5 py-2.5 leading-snug">
                  “{q}”
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Lời khuyên */}
        {scenario.advice.length > 0 && (
          <section
            aria-labelledby="loi-khuyen-phong-tranh"
            className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-card"
          >
            <h2 id="loi-khuyen-phong-tranh" className="text-lg font-bold text-brand-900">
              Lời khuyên
            </h2>
            <ul className="flex flex-col gap-2 text-base text-ink">
              {scenario.advice.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5 leading-snug">
                  <CheckCircleIcon
                    aria-hidden
                    className="mt-0.5 size-5 shrink-0 text-safe"
                    weight="fill"
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Nút chính hồng đặc cố định ở đáy, cao hơn nút Quét QR giữa BottomNav */}
        <div className="sticky bottom-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+2.25rem)] z-10 pt-1">
          <ButtonLink
            to="/cases?new=1"
            variant="primary"
            size="lg"
            block
            icon={<ChatsCircleIcon aria-hidden className="size-5" weight="bold" />}
          >
            Gửi ảnh chat kiểm tra
          </ButtonLink>
        </div>
      </div>
    </div>
  )
}
