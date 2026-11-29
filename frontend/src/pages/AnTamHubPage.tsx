import { useMemo } from 'react'
import { useCases, useScenarios } from '../api/queries'
import type { CaseSummary } from '../api/types'
import { BiLuaIcon, DocAnhChatIcon, HoSoCuaToiIcon, TraCuuIcon } from '../assets/icons'
import { DailyQuizCard } from '../components/antam/DailyQuizCard'
import {
  ScenarioInfographicCard,
  type ScenarioCaseMatch,
} from '../components/antam/ScenarioInfographicCard'
import { HERO_OVERLAP, HeroChip, HeroTitle, PageHero } from '../components/layout/PageHero'
import { ErrorState } from '../components/ui/ErrorState'
import { ServiceTile, type ServiceTileProps } from '../components/ui/ServiceTile'
import { Skeleton } from '../components/ui/Skeleton'

const HUB_ACTIONS: ServiceTileProps[] = [
  { to: '/cases?new=1', label: 'Đọc chat', Icon: DocAnhChatIcon, tint: 'pink' },
  { to: '/lookup', label: 'Tra cứu', Icon: TraCuuIcon, tint: 'violet' },
  { to: '/help', label: 'Bị lừa?', Icon: BiLuaIcon, tint: 'red' },
  { to: '/cases', label: 'Hồ sơ', Icon: HoSoCuaToiIcon, tint: 'blue' },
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
    <div className="flex flex-col">
      <PageHero labelledBy="an-tam-hero-title">
        <HeroChip />
        <HeroTitle id="an-tam-hero-title" script="an tâm hơn">
          Thấy trước chiêu lừa,
        </HeroTitle>
      </PageHero>

      <div className="flex flex-col gap-5 px-4">
        {/* Thẻ trắng đè lên dải đầu trang: 4 công cụ */}
        <nav
          aria-label="Công cụ chống lừa đảo"
          className={`${HERO_OVERLAP} rounded-[24px] bg-surface px-1 pt-3 pb-2 shadow-raised`}
        >
          <ul className="grid grid-cols-4">
            {HUB_ACTIONS.map((item) => (
              <li key={`${item.to}-${item.label}`}>
                <ServiceTile {...item} />
              </li>
            ))}
          </ul>
        </nav>

        {/* Thẻ Chiêu lừa đang gặp: cuộn ngang các kịch bản từ /api/scenarios */}
        <section aria-labelledby="chieu-lua-dang-gap" className="flex flex-col gap-3">
          <div className="-mb-1 flex items-baseline justify-between gap-2">
            <h2 id="chieu-lua-dang-gap" className="text-lg font-bold text-brand-900">
              Chiêu lừa đang gặp
            </h2>
            <span className="shrink-0 whitespace-nowrap text-xs text-ink-muted tabular-nums">
              {scenariosQuery.data ? `${scenariosQuery.data.items.length} kịch bản` : null}
            </span>
          </div>

          {scenariosQuery.isPending ? (
            <div className="h-scroller gap-3" aria-busy>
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
            <div className="h-scroller gap-3">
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
    </div>
  )
}
