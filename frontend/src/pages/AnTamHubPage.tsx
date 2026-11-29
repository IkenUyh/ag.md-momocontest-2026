import { useMemo } from 'react'
import {
  ChatsCircleIcon,
  FolderOpenIcon,
  MagnifyingGlassIcon,
  ShieldWarningIcon,
  SparkleIcon,
} from '@phosphor-icons/react'
import { useCases, useScenarios } from '../api/queries'
import type { CaseSummary } from '../api/types'
import { DailyQuizCard } from '../components/antam/DailyQuizCard'
import {
  ScenarioInfographicCard,
  type ScenarioCaseMatch,
} from '../components/antam/ScenarioInfographicCard'
import { ErrorState } from '../components/ui/ErrorState'
import { ServiceTile, type ServiceTileProps } from '../components/ui/ServiceTile'
import { Skeleton } from '../components/ui/Skeleton'

const HUB_ACTIONS: ServiceTileProps[] = [
  {
    to: '/cases?new=1',
    label: 'Phân tích đoạn chat',
    Icon: ChatsCircleIcon,
    iconClassName: 'text-brand',
  },
  {
    to: '/lookup',
    label: 'Tra cứu',
    Icon: MagnifyingGlassIcon,
    iconClassName: 'text-ai',
  },
  {
    to: '/help',
    label: 'Tôi vừa bị lừa',
    Icon: ShieldWarningIcon,
    iconClassName: 'text-danger',
  },
  {
    to: '/cases',
    label: 'Hồ sơ của tôi',
    Icon: FolderOpenIcon,
    iconClassName: 'text-info',
  },
]

function buildScenarioMatches(cases: CaseSummary[]): Map<string, ScenarioCaseMatch> {
  const byScenario = new Map<string, ScenarioCaseMatch>()
  // Ưu tiên hồ sơ thật của thiết bị trước, sau đó mới tới hồ sơ mẫu
  const ordered = [...cases].sort((a, b) => Number(a.is_demo) - Number(b.is_demo))

  for (const c of ordered) {
    if (!c.scenario || !c.current_step) continue
    if (byScenario.has(c.scenario.id)) continue
    byScenario.set(c.scenario.id, {
      caseId: c.id,
      caseTitle: c.title,
      stepIndex: c.current_step.index,
      stepTotal: c.current_step.total,
      isDemo: c.is_demo,
    })
  }
  return byScenario
}

export default function AnTamHubPage() {
  const scenariosQuery = useScenarios()
  const casesQuery = useCases()

  const matches = useMemo(
    () => buildScenarioMatches(casesQuery.data?.items ?? []),
    [casesQuery.data],
  )

  const orderedScenarios = useMemo(() => {
    const items = scenariosQuery.data?.items ?? []
    return [...items].sort((a, b) => {
      const ma = matches.get(a.id)
      const mb = matches.get(b.id)
      const rank = (m?: ScenarioCaseMatch) => (!m ? 2 : m.isDemo ? 1 : 0)
      return rank(ma) - rank(mb)
    })
  }, [scenariosQuery.data, matches])

  return (
    <div className="flex flex-col gap-5 px-4 pt-2">
      {/* Hero với chip "Bảo mật bởi AI ✦" và tiêu đề chữ viết tay hồng */}
      <section aria-labelledby="an-tam-hero-title" className="flex flex-col items-start gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[linear-gradient(90deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-3 py-1 text-xs font-semibold text-ai ring-1 ring-ai/15">
          Bảo mật bởi AI
          <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
        </span>

        <h2 id="an-tam-hero-title" className="text-xl leading-tight font-bold text-brand-900">
          Thấy trước chiêu lừa,
          <span className="mt-0.5 block font-script text-2xl leading-[1.2] font-bold text-brand">
            an tâm chuyển tiền
          </span>
        </h2>
      </section>

      {/* Lưới 4 ô chức năng */}
      <nav aria-label="Công cụ chống lừa đảo">
        <ul className="grid grid-cols-4 gap-1.5">
          {HUB_ACTIONS.map((item) => (
            <li key={`${item.to}-${item.label}`}>
              <ServiceTile {...item} />
            </li>
          ))}
        </ul>
      </nav>

      {/* Thẻ Chiêu lừa đang gặp: cuộn ngang 7 kịch bản từ /api/scenarios */}
      <section aria-labelledby="chieu-lua-dang-gap" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="chieu-lua-dang-gap" className="text-lg font-bold text-brand-900">
            Chiêu lừa đang gặp
          </h2>
          <span className="shrink-0 whitespace-nowrap text-xs text-ink-muted tabular-nums">
            7 kịch bản
          </span>
        </div>

        {scenariosQuery.isPending ? (
          <div className="-mx-4 flex gap-3 overflow-hidden px-4" aria-busy>
            <Skeleton className="h-80 w-[288px] shrink-0 rounded-[20px]" />
            <Skeleton className="h-80 w-[288px] shrink-0 rounded-[20px]" />
          </div>
        ) : scenariosQuery.isError ? (
          <ErrorState
            message={scenariosQuery.error.message}
            onRetry={() => scenariosQuery.refetch()}
            retrying={scenariosQuery.isRefetching}
          />
        ) : (
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar">
            {orderedScenarios.map((scenario) => (
              <ScenarioInfographicCard
                key={scenario.id}
                scenario={scenario}
                match={matches.get(scenario.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Thử thách hôm nay */}
      <DailyQuizCard />
    </div>
  )
}
