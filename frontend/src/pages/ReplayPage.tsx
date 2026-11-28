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
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { RiskBadge } from '../components/ui/RiskBadge'
import {
  firstDangerTurn,
  getReplay,
  transferTurn,
  type ReplayCase,
  type ReplayResult,
  type ReplayTurn,
  type ReplayTurnResult,
} from '../data/replay'
import { cn } from '../lib/cn'
import { formatVnd } from '../lib/format'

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
      <p className="flex gap-2 rounded-lg bg-info-soft p-3 text-md text-ink">
        <InfoIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-info" weight="duotone" />
        Vụ này chưa được chạy qua ag.md. Chạy <code className="font-mono">tools/replay/run.py</code>{' '}
        với backend có model thật để có kết quả.
      </p>
    )
  }
  const danger = firstDangerTurn(result)
  const verdict = result.transfer?.verdict
  return (
    <section
      aria-label="Kết quả"
      className="flex flex-col gap-2 rounded-xl bg-brand-900 p-4 text-on-brand on-dark"
    >
      {result.mock && (
        <p className="rounded-sm bg-danger px-2 py-1 text-md font-semibold text-on-danger">
          Kết quả từ AI giả lập, không dùng để trình bày.
        </p>
      )}
      <p className="text-lg font-semibold">
        {danger === null
          ? 'ag.md chưa báo Nguy hiểm ở lượt nào'
          : `ag.md báo Nguy hiểm từ lượt ${danger + 1}/${data.turns.length}`}
      </p>
      {pay !== null && (
        <p className="text-md text-brand-50">
          Nạn nhân thật chuyển tiền lần đầu ở lượt {pay + 1}.
          {danger !== null &&
            (danger <= pay
              ? ` ag.md đã báo trước ${pay - danger === 0 ? 'ngay ở lượt đó' : `${pay - danger} lượt`}.`
              : ' ag.md báo muộn hơn lần chuyển tiền đó.')}
          {verdict && ` Lúc bấm chuyển, CP2 kết luận: ${VERDICT_HEADLINE[verdict.risk_level].toLowerCase()}.`}
        </p>
      )}
      <p className="text-md text-brand-200">
        Chạy ngày {result.generated_at.slice(0, 10)}
        {result.model && ` · model ${result.model}`}
      </p>
    </section>
  )
}

function Bubble({ sender, text, contact }: { sender: 'me' | 'other'; text: string; contact: string }) {
  const mine = sender === 'me'
  return (
    <div className={cn('flex flex-col gap-0.5', mine ? 'items-end' : 'items-start')}>
      {!mine && <span className="px-1 text-md text-ink-muted">{contact}</span>}
      <p
        className={cn(
          'max-w-[85%] rounded-2xl px-3.5 py-2',
          mine ? 'rounded-br-sm bg-brand-100 text-brand-900' : 'rounded-bl-sm bg-surface shadow-card',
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
    <div className="flex flex-col gap-2 rounded-lg bg-surface p-3 shadow-[inset_0_0_0_1.5px_var(--color-hairline)]">
      <p className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 font-semibold text-brand-strong">
          <ShieldCheckIcon aria-hidden className="size-5" weight="fill" />
          ag.md
        </span>
        <RiskBadge level={r.case_risk_level} />
        {r.analysis_source === 'fallback' && (
          <span className="text-md text-ink-muted">luật dự phòng</span>
        )}
      </p>
      {r.scenario ? (
        <p className="text-md">
          <span className="font-semibold">{r.scenario.name}</span>
          {r.current_step &&
            ` · bước ${r.current_step.index}/${r.current_step.total}: ${r.current_step.name}`}
        </p>
      ) : (
        <p className="text-md text-ink-muted">Chưa xếp được vào kịch bản nào trong thư viện.</p>
      )}
      {p && (
        <div className="flex gap-2 rounded-md bg-brand-50 p-2.5 text-md text-brand-900">
          <SparkleIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="duotone" />
          <div className="flex flex-col gap-0.5">
            <span>
              <span className="font-semibold">Dự đoán bước kế: </span>
              {p.text}
            </span>
            {p.status === 'confirmed' && p.confirmed_turn !== null && (
              <span className="inline-flex items-center gap-1 font-semibold text-safe">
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
      <div className="flex gap-2 rounded-lg bg-danger-soft p-3 text-md text-danger-strong">
        <CurrencyCircleDollarIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="fill" />
        <div className="flex flex-col gap-0.5">
          <p className="font-semibold">Nạn nhân thật chuyển tiền lần đầu ở đây</p>
          {loss.total !== null && <p>Tổng thiệt hại theo bài báo: {formatVnd(loss.total)}.</p>}
          <p className="text-ink">{loss.note}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-lg bg-surface p-3 shadow-[inset_0_0_0_1.5px_var(--color-hairline)]">
        <p className="font-semibold text-brand-strong">
          CP2 khi bấm chuyển {formatVnd(t.amount)} tới {t.recipient_account}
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
          <p className="text-md">CP2 cho qua, không hỏi thêm.</p>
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
      <div className="px-4 pt-4">
        <EmptyState title="Không tìm thấy vụ này" description="Bạn quay lại danh sách nhé." />
      </div>
    )
  }
  const { data, result } = replay
  const total = data.turns.length
  const done = shown >= total

  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold text-brand-900">{data.title}</h1>
        <a
          href={data.source.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 self-start text-md font-medium text-brand-strong underline underline-offset-4"
        >
          <NewspaperIcon aria-hidden className="size-5" weight="duotone" />
          {data.source.outlet}, {formatDate(data.source.date)}
          <ArrowSquareOutIcon aria-hidden className="size-4" />
        </a>
        <p className="text-md text-ink-muted">
          {data.victim}. Lời thoại do đội viết lại theo mô tả của bài, không phải tin nhắn gốc. Mỗi
          lượt ghi rõ bài báo nói gì. Tên và số tài khoản là dữ liệu giả.
        </p>
      </header>

      <Summary data={data} result={result} />

      <ol className="flex flex-col gap-5" aria-live="polite">
        {data.turns.slice(0, shown).map((turn, i) => {
          const r = result?.turns[i]
          return (
            <li key={i} ref={i === shown - 1 ? lastRef : undefined} className="flex scroll-mt-20 flex-col gap-2.5">
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-brand-900">
                  Lượt {i + 1}/{total}
                </span>
                <span className="text-md text-ink-muted">{turn.when}</span>
              </p>
              <p className="rounded-md bg-ground px-3 py-2 text-md text-ink-muted">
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

      {done ? (
        <Button variant="secondary" onClick={() => setShown(1)}>
          Xem lại từ đầu
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          <Button onClick={() => setShown((n) => n + 1)}>
            Lượt tiếp theo ({shown + 1}/{total})
          </Button>
          <Button variant="ghost" onClick={() => setShown(total)}>
            Xem hết
          </Button>
        </div>
      )}
    </div>
  )
}
