import { useEffect, useRef, useState } from 'react'
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CurrencyCircleDollarIcon,
  InfoIcon,
  NewspaperIcon,
  ShieldCheckIcon,
  SparkleIcon,
} from '@phosphor-icons/react'
import { useParams } from 'react-router-dom'
import { HERO_OVERLAP, HeroText, HeroTitle, PageHero } from '../components/layout/PageHero'
import { MoreText } from '../components/ui/MoreText'
import { Button } from '../components/ui/Button'
import { DemoBadge } from '../components/ui/DemoMark'
import { EmptyState } from '../components/ui/EmptyState'
import { RiskBadge } from '../components/ui/RiskBadge'
import {
  firstDangerTurn,
  getReplay,
  lossLabel,
  transferTurn,
  type ReplayCase,
  type ReplayResult,
  type ReplayTurn,
  type ReplayTurnResult,
} from '../data/replay'
import { cn } from '../lib/cn'
import { formatDayMonthYear, formatVnd, formatVndShort } from '../lib/format'

const VERDICT_HEADLINE = {
  danger: 'Bạn nên dừng giao dịch này',
  check: 'Bạn nên kiểm tra lại trước khi chuyển',
  safe: 'Chưa thấy dấu hiệu lừa đảo',
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function Summary({ data, result }: { data: ReplayCase; result: ReplayResult | null }) {
  const pay = transferTurn(data)
  if (!result) {
    return (
      <p className="flex gap-2 rounded-[16px] bg-info-soft p-3.5 text-md text-ink">
        <InfoIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-info" weight="duotone" />
        {/* Đội chạy tools/replay/run.py với máy chủ thật để có kết quả */}
        <span>Vụ này chưa có kết quả.</span>
      </p>
    )
  }
  const danger = firstDangerTurn(result)
  const verdict = result.transfer?.verdict
  return (
    <section
      aria-label="Kết quả"
      className="on-dark flex flex-col gap-2 rounded-[20px] bg-[linear-gradient(155deg,var(--color-hero-from)_0%,var(--color-hero-mid)_54%,var(--color-hero-to)_100%)] p-4 text-white shadow-raised"
    >
      {result.mock && (
        <p className="rounded-[10px] bg-danger px-2.5 py-1.5 text-md font-semibold text-on-danger">
          Kết quả từ AI giả lập, không dùng để trình bày.
        </p>
      )}
      <p className="text-lg font-bold tabular-nums">
        {danger === null
          ? 'Chưa cảnh báo Nguy hiểm ở lượt nào'
          : `Cảnh báo Nguy hiểm từ lượt ${danger + 1}/${data.turns.length}`}
      </p>
      {pay !== null && (
        <p className="text-md text-white/90 tabular-nums">
          {data.turns[pay].transfer?.stopped
            ? `Nạn nhân thật định chuyển tiền ở lượt ${pay + 1}.`
            : `Nạn nhân thật chuyển tiền lần đầu ở lượt ${pay + 1}.`}
          {danger !== null &&
            (danger < pay
              ? ` Cảnh báo sớm hơn ${pay - danger} lượt so với lúc chuyển tiền.`
              : danger === pay
                ? ' Cảnh báo ngay ở lượt chuyển tiền đó.'
                : ' Cảnh báo muộn hơn lần chuyển tiền đó.')}
          {verdict &&
            ` Lúc bấm chuyển, trợ lý kết luận: ${VERDICT_HEADLINE[verdict.risk_level].toLowerCase()}.`}
        </p>
      )}
      <p className="text-xs text-white/75 tabular-nums">
        {/* generated_at ghi giờ UTC, cắt chuỗi sẽ ra 29/11 cho lượt chạy sáng 30/11 */}
        Chạy ngày {formatDayMonthYear(result.generated_at)}
      </p>
    </section>
  )
}

function Bubble({
  sender,
  text,
  contact,
}: {
  sender: 'me' | 'other'
  text: string
  contact: string
}) {
  const mine = sender === 'me'
  return (
    <div
      className={cn(
        't-bubble-in flex flex-col gap-0.5',
        mine ? 't-bubble-in--me items-end' : 't-bubble-in--other items-start',
      )}
    >
      {!mine && <span className="px-1 text-xs font-medium text-ink-muted">{contact}</span>}
      <p
        className={cn(
          'max-w-[85%] px-3.5 py-2.5 text-base leading-snug',
          mine
            ? 'rounded-[18px] rounded-br-[6px] bg-brand text-on-brand shadow-card'
            : 'rounded-[18px] rounded-bl-[6px] bg-ground text-ink ring-1 ring-hairline',
        )}
      >
        {text}
      </p>
    </div>
  )
}

function AgPanel({ r, turnCount }: { r: ReplayTurnResult; turnCount: number }) {
  const p = r.prediction
  return (
    <div className="flex flex-col gap-2 rounded-[12px] bg-ground/60 p-3.5 ring-1 ring-hairline">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-bold text-brand-strong">
            <ShieldCheckIcon aria-hidden className="size-5" weight="fill" />
            App
          </span>
          <RiskBadge level={r.case_risk_level} />
          {r.analysis_source === 'fallback' && (
            <span className="text-xs text-ink-muted">luật dự phòng</span>
          )}
        </p>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-0.5 text-xs font-semibold text-ai">
          Bảo mật bởi AI
          <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
        </span>
      </div>
      {r.scenario ? (
        <p className="text-md">
          <span className="font-semibold">{r.scenario.name}</span>
          {r.current_step && (
            <span className="tabular-nums">
              {` · bước ${r.current_step.index}/${r.current_step.total}: ${r.current_step.name}`}
            </span>
          )}
        </p>
      ) : (
        <p className="text-md text-ink-muted">Chưa xếp được vào kịch bản nào trong thư viện.</p>
      )}
      {p && (
        <div className="flex gap-2 rounded-[10px] bg-brand-50 p-2.5 text-md text-brand-900">
          <SparkleIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="duotone" />
          <div className="flex flex-col gap-0.5">
            <span>
              <span className="font-semibold">Dự đoán bước kế: </span>
              {p.text}
            </span>
            {p.status === 'confirmed' && p.confirmed_turn !== null && (
              <span className="inline-flex items-center gap-1 font-semibold text-safe tabular-nums">
                <CheckCircleIcon aria-hidden className="size-5" weight="fill" />
                Thành sự thật ở lượt {p.confirmed_turn + 1}/{turnCount}
              </span>
            )}
          </div>
        </div>
      )}
      {r.advice && <p className="text-md text-ink-muted">{r.advice}</p>}
    </div>
  )
}

function TransferBlock({
  turn,
  result,
  loss,
}: {
  turn: ReplayTurn
  result: ReplayResult | null
  loss: ReplayCase['loss']
}) {
  const t = turn.transfer!
  const cp2 = result?.transfer
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 rounded-[12px] bg-danger-soft p-3.5 text-md text-danger-strong">
        <CurrencyCircleDollarIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="fill" />
        <div className="flex flex-col gap-0.5">
          <p className="font-semibold">
            {t.stopped
              ? 'Nạn nhân thật định chuyển tiền ở đây và được chặn kịp'
              : 'Nạn nhân thật chuyển tiền lần đầu ở đây'}
          </p>
          {lossLabel(loss, formatVndShort) && (
            <p className="tabular-nums">
              Tổng thiệt hại theo bài báo: {lossLabel(loss, formatVndShort)}.
            </p>
          )}
          <p className="text-ink">{loss.note}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-[12px] bg-surface p-3.5 ring-1 ring-hairline">
        <p className="font-semibold text-brand-strong tabular-nums">
          Trợ lý khi bấm chuyển {formatVnd(t.amount)} tới {t.recipient_account}
        </p>
        <p className="text-md text-ink-muted">{t.amount_note}</p>
        {cp2?.verdict ? (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <RiskBadge level={cp2.verdict.risk_level} />
              <span className="font-semibold">{VERDICT_HEADLINE[cp2.verdict.risk_level]}</span>
            </p>
            {cp2.questions.length > 0 && (
              <ol className="flex list-decimal flex-col gap-0.5 pl-5 text-md text-ink-muted">
                {cp2.questions.map((q, i) => (
                  <li key={i}>
                    {q} <span className="text-ink">({t.answers[i] ?? 'không trả lời'})</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="whitespace-pre-line text-md">
              {/* Giờ trong câu nhắc lại dự đoán là lúc chạy script, không phải ngày trong vụ */}
              {cp2.verdict.explanation.replace(
                /^Lúc \d{1,2}:\d{2} ngày \d{1,2}\/\d{1,2}(\/\d{4})?, /,
                'Trước đó, ',
              )}
            </p>
          </>
        ) : cp2 ? (
          <p className="text-md">Trợ lý cho qua, không hỏi thêm.</p>
        ) : (
          <p className="text-md text-ink-muted">Chưa có kết quả.</p>
        )}
      </div>
    </div>
  )
}

/** Xem lại một vụ theo từng lượt tin nhắn. */
export default function ReplayPage() {
  const { id = '' } = useParams()
  const replay = getReplay(id)
  const [shown, setShown] = useState(1)
  const lastRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (shown > 1) lastRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [shown])

  if (!replay) {
    return (
      <div className="flex flex-col">
        <PageHero label="Vụ thật" />
        <div className={`${HERO_OVERLAP} px-4`}>
          <EmptyState title="Không tìm thấy vụ này" description="Bạn quay lại danh sách nhé." />
        </div>
      </div>
    )
  }
  const { data, result } = replay
  const total = data.turns.length
  const done = shown >= total

  return (
    <div className="flex flex-col pb-4">
      <PageHero labelledBy="replay-title">
        <HeroTitle id="replay-title">{data.title}</HeroTitle>
        <HeroText>
          <a
            href={data.source.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-white underline underline-offset-4"
          >
            <NewspaperIcon aria-hidden className="size-5" weight="duotone" />
            <span className="tabular-nums">
              {data.source.outlet}, {formatDate(data.source.date)}
            </span>
            <ArrowSquareOutIcon aria-hidden className="size-4" />
          </a>
        </HeroText>
      </PageHero>

      <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
        <header className="flex flex-col gap-2.5 rounded-[24px] bg-surface p-4 text-md text-ink-muted shadow-raised">
          <DemoBadge className="self-start" />
          <MoreText summary={`${data.victim}. Tên và số tài khoản là dữ liệu giả.`}>
            <p>
              Lời thoại do đội viết lại theo mô tả của bài, không phải tin nhắn gốc. Mỗi lượt ghi rõ
              bài báo nói gì.
            </p>
          </MoreText>
          {data.cause && (
            <p className="rounded-[12px] bg-ground px-3 py-2 text-ink">
              <span className="font-semibold">Vì sao nạn nhân tin: </span>
              {data.cause}
            </p>
          )}
        </header>

        <Summary data={data} result={result} />

        <ol className="flex flex-col gap-4" aria-live="polite">
          {data.turns.slice(0, shown).map((turn, i) => {
            const r = result?.turns[i]
            return (
              <li
                key={i}
                ref={i === shown - 1 ? lastRef : undefined}
                className="flex scroll-mt-20 flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card"
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-brand-900 tabular-nums">
                    Lượt {i + 1}/{total}
                  </span>
                  <span className="text-xs font-medium text-ink-muted tabular-nums">
                    {turn.when}
                  </span>
                </p>
                <p className="rounded-[12px] bg-ground px-3 py-2 text-md text-ink-muted">
                  <span className="font-semibold text-ink">Theo bài báo: </span>
                  {turn.based_on}
                </p>
                <div className="flex flex-col gap-2">
                  {turn.messages.map((m, j) => (
                    <Bubble key={j} sender={m.sender} text={m.text} contact={data.contact} />
                  ))}
                </div>
                {r && <AgPanel r={r} turnCount={total} />}
                {turn.transfer && <TransferBlock turn={turn} result={result} loss={data.loss} />}
              </li>
            )
          })}
        </ol>

        {done && data.outcome && (
          <section
            aria-labelledby="replay-outcome"
            className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 shadow-card"
          >
            <h2 id="replay-outcome" className="font-bold text-brand-900">
              Vụ thật kết thúc ra sao
            </h2>
            <p className="self-start rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-strong">
              {data.outcome.label}
            </p>
            <p className="text-md text-ink">{data.outcome.text}</p>
            {lossLabel(data.loss, formatVndShort) && (
              <p className="text-md text-ink-muted tabular-nums">
                Thiệt hại theo bài báo: {lossLabel(data.loss, formatVndShort)}.
              </p>
            )}
          </section>
        )}

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-hairline bg-surface/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md">
          {done ? (
            <Button variant="secondary" size="lg" block onClick={() => setShown(1)}>
              Xem lại từ đầu
            </Button>
          ) : (
            <>
              <Button size="lg" block onClick={() => setShown((n) => n + 1)}>
                <span className="tabular-nums">
                  Lượt tiếp theo ({shown + 1}/{total})
                </span>
              </Button>
              <Button variant="ghost" block onClick={() => setShown(total)}>
                Xem hết
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
