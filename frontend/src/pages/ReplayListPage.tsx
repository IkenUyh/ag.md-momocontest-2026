import { CaretRightIcon, NewspaperIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { HERO_OVERLAP, HeroText, HeroTitle, PageHero } from '../components/layout/PageHero'
import { MoreText } from '../components/ui/MoreText'
import { DemoBadge } from '../components/ui/DemoMark'
import { RiskBadge } from '../components/ui/RiskBadge'
import { firstDangerTurn, getReplay, lossLabel, REPLAY_CASES, transferTurn } from '../data/replay'
import { formatVndShort } from '../lib/format'

/** Danh sách vụ lừa đảo dựng lại theo báo để xem ag.md báo động ở lượt nào. */
export default function ReplayListPage() {
  return (
    <div className="flex flex-col pb-6">
      <PageHero labelledBy="replay-hero-title">
        <HeroTitle id="replay-hero-title">Xem lại vụ lừa thật</HeroTitle>
        <HeroText>Từng tin nhắn, dựng lại theo báo.</HeroText>
      </PageHero>

      <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
        <section className="flex flex-col gap-2 rounded-[24px] bg-surface p-4 text-md text-ink-muted shadow-raised">
          <DemoBadge className="self-start" />
          <MoreText summary="Tên và số tài khoản đều là giả.">
            <p>
              Bạn bấm qua từng lượt tin nhắn để thấy ag.md nói gì ở mỗi lượt, và nạn nhân thật đã
              chuyển tiền ở đâu.
            </p>
          </MoreText>
        </section>
        <ul className="flex flex-col gap-3">
          {REPLAY_CASES.map((c) => {
            const result = getReplay(c.id)?.result ?? null
            const pay = transferTurn(c)
            const danger = result ? firstDangerTurn(result) : null
            return (
              <li key={c.id}>
                <Link
                  to={`/tai-hien/${c.id}`}
                  className="flex items-center gap-3 rounded-[20px] bg-surface p-4 shadow-card transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                    <NewspaperIcon aria-hidden className="size-6" weight="duotone" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-bold text-brand-900">{c.title}</span>
                    <span className="text-md text-ink-muted tabular-nums">
                      {c.source.outlet} · {c.turns.length} lượt
                      {lossLabel(c.loss, formatVndShort) &&
                        ` · mất ${lossLabel(c.loss, formatVndShort)}`}
                    </span>
                    {c.outcome && (
                      <span className="text-md font-medium text-brand-strong">
                        {c.outcome.label}
                      </span>
                    )}
                    {result && danger !== null && pay !== null && (
                      <span className="flex flex-wrap items-center gap-1.5 text-md tabular-nums">
                        <RiskBadge level="danger" />
                        {danger <= pay
                          ? `từ lượt ${danger + 1}, trước lần chuyển tiền ở lượt ${pay + 1}`
                          : `từ lượt ${danger + 1}, sau lần chuyển tiền ở lượt ${pay + 1}`}
                      </span>
                    )}
                    {!result && <span className="text-md text-ink-muted">Chưa chạy kết quả</span>}
                  </span>
                  <CaretRightIcon
                    aria-hidden
                    className="size-5 shrink-0 text-ink-muted"
                    weight="bold"
                  />
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
