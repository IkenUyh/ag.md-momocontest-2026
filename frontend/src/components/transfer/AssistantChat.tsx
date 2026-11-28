import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FastForwardIcon, PaperPlaneRightIcon, ShieldCheckIcon } from '@phosphor-icons/react'
import type { TransferQuestion } from '../../api/types'
import { cn } from '../../lib/cn'
import { InlineError } from '../ui/InlineError'
import { inputClasses } from '../ui/fieldClasses'

export type ChatTurn = { from: 'assistant' | 'me'; text: string }

type Props = {
  turns: ChatTurn[]
  current: TransferQuestion | null
  busy: boolean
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

/** Trợ lý hỏi tối đa 3 câu. Mỗi câu có câu trả lời gợi ý, người dùng vẫn gõ tự do được. */
export function AssistantChat({
  turns,
  current,
  busy,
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

  const busyText = skipping ? 'Trợ lý đang kết luận' : 'Trợ lý đang xem câu trả lời'

  return (
    <section aria-label="Trợ lý kiểm tra giao dịch" className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-xl bg-brand-900 p-4 text-on-brand">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-800 text-brand-300">
          <ShieldCheckIcon aria-hidden className="size-6" weight="duotone" />
        </span>
        <p className="text-md text-brand-50">
          Giao dịch này có điểm cần xem lại. Trợ lý hỏi bạn vài câu ngắn, tối đa 3 câu. Bạn vẫn là
          người quyết định cuối cùng.
        </p>
      </div>

      <ol aria-live="polite" className="flex flex-col gap-3">
        {turns.map((t, i) => (
          <li
            key={i}
            className={cn(
              'flex max-w-[88%] flex-col gap-1',
              t.from === 'me' ? 'self-end items-end' : 'self-start',
            )}
          >
            <span className="px-1 text-md text-ink-muted">
              {t.from === 'me' ? 'Bạn' : 'Trợ lý'}
            </span>
            <p
              className={cn(
                'rounded-2xl px-4 py-3',
                t.from === 'me'
                  ? 'rounded-br-md bg-brand-strong text-on-brand'
                  : 'rounded-bl-md bg-surface shadow-card',
              )}
            >
              {t.text}
            </p>
          </li>
        ))}
        {busy && (
          <li className="self-start rounded-2xl rounded-bl-md bg-surface px-4 py-3 shadow-card">
            <span className="t-shimmer font-medium" data-text={busyText}>
              {busyText}
            </span>
          </li>
        )}
      </ol>

      {current && !busy && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-md font-semibold text-ink-muted">
              Câu {current.question_number} trên 3. Chọn một câu hoặc tự gõ:
            </p>
            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                aria-label="Bỏ qua câu hỏi, xem kết luận luôn"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-md font-semibold text-brand-strong underline underline-offset-4 transition-[background-color] duration-150 hover:bg-brand-50"
              >
                Bỏ qua
                <FastForwardIcon aria-hidden className="size-4" weight="bold" />
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {current.suggested_answers.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onAnswer(a)}
                className="min-h-12 rounded-lg bg-surface px-4 py-3 text-left font-medium text-brand-900 shadow-[inset_0_0_0_1.5px_var(--color-brand-200),0_1px_2px_rgb(61_10_36/0.05)] transition-[background-color,scale] duration-150 hover:bg-brand-50 active:scale-[0.98]"
              >
                {a}
              </button>
            ))}
          </div>
          <form onSubmit={send} className="flex gap-2">
            <label htmlFor="tf-free-answer" className="sr-only">
              Câu trả lời của bạn
            </label>
            <input
              id="tf-free-answer"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={ANSWER_MAX}
              placeholder="Hoặc gõ câu trả lời của bạn"
              className={inputClasses}
            />
            <button
              type="submit"
              aria-label="Gửi câu trả lời"
              disabled={!text.trim()}
              className="grid size-12 shrink-0 place-items-center self-center rounded-full bg-brand text-on-brand transition-[background-color,opacity,scale] duration-150 hover:bg-brand-strong active:scale-[0.94] disabled:opacity-40"
            >
              <PaperPlaneRightIcon aria-hidden className="size-6" weight="fill" />
            </button>
          </form>
        </div>
      )}

      {error != null && !busy && <InlineError error={error} onRetry={onRetry} />}
      <div ref={endRef} />
    </section>
  )
}
