import { useState } from 'react'
import { CheckCircleIcon, CheckIcon, CopyIcon, SealQuestionIcon } from '@phosphor-icons/react'
import { Button } from '../ui/Button'

/** Câu hỏi gợi ý để người dùng tự kiểm chứng, và những việc nên làm. */
export function VerifyCard({ question, advice }: { question: string | null; advice: string[] }) {
  const [copied, setCopied] = useState(false)
  if (!question && advice.length === 0) return null

  async function copy() {
    if (!question) return
    try {
      await navigator.clipboard.writeText(question)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Trình duyệt chặn quyền chép thì người dùng vẫn đọc và gõ lại được
    }
  }

  return (
    <section
      aria-labelledby="tu-kiem-chung"
      className="flex flex-col gap-4 rounded-[20px] bg-[linear-gradient(135deg,var(--color-brand-50),var(--color-brand-100))] p-4 shadow-card ring-1 ring-brand-200/70"
    >
      <h2
        id="tu-kiem-chung"
        className="flex items-center gap-2 text-lg font-bold text-brand-900"
      >
        <SealQuestionIcon aria-hidden className="size-6 text-brand-strong" weight="duotone" />
        Tự kiểm chứng
      </h2>

      {question && (
        <div className="flex flex-col gap-3">
          <p className="text-md text-brand-900">Bạn thử hỏi lại người đó câu này:</p>
          <p className="rounded-[12px] bg-surface p-3.5 font-medium shadow-card">{question}</p>
          <Button
            variant="secondary"
            onClick={copy}
            icon={
              copied ? (
                <CheckIcon aria-hidden className="size-5" weight="bold" />
              ) : (
                <CopyIcon aria-hidden className="size-5" weight="bold" />
              )
            }
          >
            <span aria-live="polite">{copied ? 'Đã chép câu hỏi' : 'Chép câu hỏi'}</span>
          </Button>
        </div>
      )}

      {advice.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold text-brand-900">Bạn nên làm</p>
          <ul className="flex flex-col gap-2">
            {advice.map((a, i) => (
              <li key={i} className="flex gap-2 text-md">
                <CheckCircleIcon
                  aria-hidden
                  className="mt-0.5 size-5 shrink-0 text-brand"
                  weight="fill"
                />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
