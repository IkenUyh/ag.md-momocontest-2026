import { useState, type FormEvent } from 'react'
import { CaretRightIcon, CheckCircleIcon, XCircleIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { getTodayKey, getTodayQuiz, readQuizResult, writeQuizResult } from '../../data/dailyQuiz'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'

/** Thẻ câu đố trắc nghiệm theo ngày ở Hub Chống lừa đảo. */
export function DailyQuizCard() {
  const dateKey = getTodayKey()
  const quiz = getTodayQuiz()
  const saved = readQuizResult(dateKey, quiz.id)

  const [selected, setSelected] = useState<number | null>(saved?.selectedIndex ?? null)
  const [submittedIndex, setSubmittedIndex] = useState<number | null>(saved?.selectedIndex ?? null)

  const answered = submittedIndex !== null
  const isCorrect = answered && submittedIndex === quiz.correctIndex

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (selected === null || answered) return
    setSubmittedIndex(selected)
    writeQuizResult(dateKey, quiz.id, selected)
  }

  return (
    <section
      aria-labelledby="thu-thach-hom-nay"
      className="flex flex-col gap-3.5 rounded-[20px] bg-surface p-4 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="thu-thach-hom-nay" className="text-lg font-bold text-brand-900">
          Thử thách hôm nay
        </h2>
        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-strong">
          {quiz.scenarioName}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-base font-semibold leading-snug text-ink">
            {quiz.question}
          </legend>

          {quiz.options.map((option, idx) => {
            const checked = selected === idx
            const isRightOption = idx === quiz.correctIndex
            const isWrongPicked = answered && submittedIndex === idx && !isRightOption

            return (
              <label
                key={option}
                className={cn(
                  'flex min-h-12 items-start gap-3 rounded-[12px] p-3.5 text-md transition-[background-color,box-shadow] duration-150',
                  'has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand',
                  answered ? 'cursor-default' : 'cursor-pointer',
                  !answered &&
                    (checked
                      ? 'bg-brand-50/75 ring-1.5 ring-brand'
                      : 'bg-surface ring-1 ring-hairline hover:bg-brand-50/40'),
                  answered && isRightOption && 'bg-safe-soft ring-1.5 ring-safe',
                  answered && isWrongPicked && 'bg-danger-soft ring-1.5 ring-danger',
                  answered &&
                    !isRightOption &&
                    !isWrongPicked &&
                    'bg-surface ring-1 ring-hairline opacity-75',
                )}
              >
                <input
                  type="radio"
                  name={`daily-quiz-${quiz.id}`}
                  value={idx}
                  checked={checked}
                  disabled={answered}
                  onChange={() => setSelected(idx)}
                  className="sr-only"
                />

                {/* Nút radio tròn hoặc icon kết quả sau khi trả lời */}
                {answered && isRightOption ? (
                  <CheckCircleIcon
                    aria-hidden
                    className="mt-0.5 size-5 shrink-0 text-safe"
                    weight="fill"
                  />
                ) : answered && isWrongPicked ? (
                  <XCircleIcon
                    aria-hidden
                    className="mt-0.5 size-5 shrink-0 text-danger"
                    weight="fill"
                  />
                ) : (
                  <span
                    aria-hidden
                    className={cn(
                      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-[border-color] duration-150',
                      checked ? 'border-brand' : 'border-ink-muted/50',
                    )}
                  >
                    {checked && <span className="size-2.5 rounded-full bg-brand" />}
                  </span>
                )}

                <span className="flex-1 leading-snug text-ink">{option}</span>
              </label>
            )
          })}
        </fieldset>

        {!answered ? (
          <Button type="submit" variant="secondary" block disabled={selected === null}>
            Trả lời
          </Button>
        ) : (
          <div
            role="status"
            className={cn(
              'flex flex-col gap-1.5 rounded-[12px] p-3.5 text-md',
              isCorrect ? 'bg-safe-soft text-safe' : 'bg-brand-50 text-brand-900',
            )}
          >
            <p className="font-bold">
              {isCorrect ? 'Chính xác!' : 'Chưa đúng rồi, xem giải thích nhé:'}
            </p>
            <p className="leading-snug text-ink">{quiz.explanation}</p>
            <Link
              to={`/an-tam/kich-ban/${quiz.scenarioId}`}
              className="mt-0.5 inline-flex min-h-11 items-center gap-0.5 self-start text-sm font-semibold text-brand-strong hover:underline"
            >
              Xem chi tiết chiêu lừa này
              <CaretRightIcon aria-hidden className="size-4" weight="bold" />
            </Link>
          </div>
        )}
      </form>
    </section>
  )
}
