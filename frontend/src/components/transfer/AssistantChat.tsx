import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  FastForwardIcon,
  PaperPlaneRightIcon,
  ShieldCheckIcon,
  SparkleIcon,
} from '@phosphor-icons/react'
import type { TransferQuestion } from '../../api/types'
import { CP2_TYPING_SHIMMER_DELAY_MS } from '../../lib/aiWait'
import { cn } from '../../lib/cn'
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion'
import { InlineError } from '../ui/InlineError'

export type ChatTurn = { from: 'assistant' | 'me'; text: string }

type WaitingMode = 'question' | 'verdict'

type Props = {
  turns: ChatTurn[]
  current: TransferQuestion | null
  busy: boolean
  /** Chế độ chờ của trợ lý: hỏi câu tiếp hay tổng hợp kết luận */
  waitingMode?: WaitingMode
  /** Đang bỏ qua các câu hỏi để trợ lý kết luận luôn */
  skipping?: boolean
  error: unknown
  /** Gửi lại câu trả lời vừa lỗi */
  onRetry?: () => void
  onAnswer: (answer: string) => void
  /** Bỏ qua các câu hỏi còn lại, đi thẳng tới kết luận */
  onSkip?: () => void
}

const ANSWER_MAX = 500

function TypingBubble({ mode }: { mode: WaitingMode }) {
  const reducedMotion = usePrefersReducedMotion()
  const [longWait, setLongWait] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setLongWait(true), CP2_TYPING_SHIMMER_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const longLabel = mode === 'verdict' ? 'Trợ lý đang tổng hợp' : 'Trợ lý đang nghĩ câu hỏi'

  return (
    <li
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="t-bubble-in t-bubble-in--other flex items-end gap-2"
    >
      <span
        aria-hidden
        className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-strong"
      >
        <ShieldCheckIcon className="size-4" weight="duotone" />
      </span>
      <div className="rounded-[18px] rounded-bl-[6px] bg-surface px-3.5 py-2.5 ring-1 ring-hairline">
        {longWait ? (
          reducedMotion ? (
            <span className="text-md font-medium text-brand-900">{longLabel}</span>
          ) : (
            <span className="t-think-enter t-shimmer text-md font-medium" data-text={longLabel}>
              {longLabel}
            </span>
          )
        ) : reducedMotion ? (
          <span className="text-md font-medium text-ink-muted">Trợ lý đang xem...</span>
        ) : (
          <>
            <span aria-hidden className="t-typing-dots">
              <span className="t-typing-dot" />
              <span className="t-typing-dot" />
              <span className="t-typing-dot" />
            </span>
            <span className="sr-only">Trợ lý đang nhập</span>
          </>
        )}
      </div>
    </li>
  )
}

/** Khung trò chuyện kiểu bong bóng của Trợ lý Second Look trước khi tiền rời ví. */
export function AssistantChat({
  turns,
  current,
  busy,
  waitingMode,
  skipping = false,
  error,
  onRetry,
  onAnswer,
  onSkip,
}: Props) {
  const [text, setText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  // Chữ tự gõ chỉ xóa khi trợ lý đã sang câu mới. Gửi lỗi thì chữ vẫn còn để gửi lại.
  const [askedNumber, setAskedNumber] = useState(current?.question_number)
  if (current && current.question_number !== askedNumber) {
    setAskedNumber(current.question_number)
    setText('')
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [turns.length, busy])

  function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim() || busy) return
    onAnswer(text.trim())
  }

  const mode: WaitingMode = waitingMode ?? (skipping ? 'verdict' : 'question')

  return (
    <section
      aria-label="Trò chuyện với Trợ lý Second Look"
      className="overflow-hidden rounded-[20px] bg-surface shadow-card"
    >
      {/* Đầu khung: avatar trợ lý, tên Trợ lý, chip AI và nút bỏ qua */}
      <header className="flex items-center gap-3 border-b border-hairline bg-surface px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,var(--color-brand-400),var(--color-brand))] text-white shadow-card">
          <ShieldCheckIcon aria-hidden className="size-6" weight="duotone" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-base font-bold whitespace-nowrap text-brand-900">Trợ lý</h2>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ai">
              Bảo mật bởi AI
              <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
            </span>
          </div>
          <p className="text-xs text-ink-muted">Hỏi nhanh tối đa 3 câu · Bạn luôn tự quyết</p>
        </div>
        {current && !busy && onSkip && (
          <button
            type="button"
            onClick={onSkip}
            aria-label="Bỏ qua câu hỏi, xem kết luận luôn"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-ground px-3 text-sm font-semibold text-brand-strong transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.96]"
          >
            Bỏ qua
            <FastForwardIcon aria-hidden className="size-4" weight="bold" />
          </button>
        )}
      </header>

      {/* Vùng bong bóng trò chuyện */}
      <div className="bg-ground/60 px-3.5 py-4">
        <ol aria-live="polite" className="flex flex-col gap-3">
          {turns.map((t, i) => (
            <li
              key={i}
              className={cn(
                't-bubble-in flex items-end gap-2',
                t.from === 'me'
                  ? 't-bubble-in--me justify-end'
                  : 't-bubble-in--other justify-start',
              )}
            >
              {t.from === 'assistant' && (
                <span
                  aria-hidden
                  className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-strong"
                >
                  <ShieldCheckIcon className="size-4" weight="duotone" />
                </span>
              )}
              <p
                className={cn(
                  'max-w-[82%] px-3.5 py-2.5 text-base leading-snug',
                  t.from === 'me'
                    ? 'rounded-[18px] rounded-br-[6px] bg-brand text-on-brand shadow-card'
                    : 'rounded-[18px] rounded-bl-[6px] bg-surface text-ink ring-1 ring-hairline',
                )}
              >
                {t.text}
              </p>
            </li>
          ))}

          {busy && <TypingBubble key={`${mode}-${turns.length}`} mode={mode} />}
        </ol>
        <div ref={endRef} />
      </div>

      {/* Câu gợi ý dạng chip viền bo tròn + ô tự gõ ở đáy */}
      {current && !busy && (
        <div className="flex flex-col gap-3 border-t border-hairline bg-surface p-3.5">
          <p className="text-xs font-semibold text-ink-muted tabular-nums">
            Câu {current.question_number}/3 · Chọn nhanh hoặc tự trả lời
          </p>
          <div className="flex flex-wrap gap-2">
            {current.suggested_answers.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onAnswer(a)}
                className="min-h-11 rounded-full border-[1.5px] border-brand-200 bg-surface px-3.5 py-2 text-left text-sm font-medium text-brand-900 transition-[background-color,border-color,scale] duration-150 hover:border-brand-300 hover:bg-brand-50 active:scale-[0.97]"
              >
                {a}
              </button>
            ))}
          </div>
          <form
            onSubmit={send}
            className="flex items-center gap-2 rounded-full border-[1.5px] border-hairline bg-ground/70 py-1 pr-1 pl-3.5 focus-within:border-brand focus-within:bg-surface"
          >
            <label htmlFor="tf-free-answer" className="sr-only">
              Câu trả lời của bạn
            </label>
            <input
              id="tf-free-answer"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={ANSWER_MAX}
              placeholder="Nhắn cho Trợ lý..."
              className="min-w-0 flex-1 bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink-muted"
            />
            <button
              type="submit"
              aria-label="Gửi câu trả lời"
              disabled={!text.trim()}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-on-brand transition-[background-color,opacity,scale] duration-150 hover:bg-brand-strong active:scale-[0.96] disabled:opacity-40"
            >
              <PaperPlaneRightIcon aria-hidden className="size-5" weight="fill" />
            </button>
          </form>
        </div>
      )}

      {error != null && !busy && (
        <div className="border-t border-hairline p-3.5">
          <InlineError error={error} onRetry={onRetry} />
        </div>
      )}
    </section>
  )
}
