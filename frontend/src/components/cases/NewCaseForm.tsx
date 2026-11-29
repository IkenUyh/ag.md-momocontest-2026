import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Channel } from '../../api/types'
import { isClientError } from '../../api/client'
import { useCreateCase } from '../../api/queries'
import { cn } from '../../lib/cn'
import { CHANNEL_LABELS, CHANNELS } from '../../lib/labels'
import { Button } from '../ui/Button'
import { InlineError } from '../ui/InlineError'
import { inputClasses, labelClasses } from '../ui/fieldClasses'

const TITLE_MAX = 80

/** Form mở hồ sơ mới: đặt tên cho người lạ và chọn kênh đang nói chuyện. */
export function NewCaseForm({ onCancel }: { onCancel: () => void }) {
  const navigate = useNavigate()
  const create = useCreateCase()
  const [title, setTitle] = useState('')
  const [channel, setChannel] = useState<Channel>('zalo')
  const [touched, setTouched] = useState(false)

  const titleError = touched && !title.trim() ? 'Bạn đặt một cái tên để dễ nhớ nhé.' : null

  function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!title.trim()) return
    send()
  }

  function send() {
    create.mutate(
      { title: title.trim(), channel },
      { onSuccess: (c) => navigate(`/cases/${c.id}`) },
    )
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-5 rounded-[20px] bg-surface p-4 shadow-raised"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="case-title" className={labelClasses}>
          Bạn gọi người này là gì?
        </label>
        <input
          id="case-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => setTouched(true)}
          maxLength={TITLE_MAX}
          placeholder="Ví dụ: Người tự xưng công an"
          aria-invalid={!!titleError}
          aria-describedby={titleError ? 'case-title-error' : undefined}
          className={inputClasses}
          autoFocus
        />
        {titleError && (
          <p id="case-title-error" className="text-md text-danger">
            {titleError}
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={cn(labelClasses, 'mb-2')}>Hai bên đang nói chuyện qua đâu?</legend>
        <div className="flex flex-wrap gap-2">
          {CHANNELS.map((c) => (
            <label
              key={c}
              className={cn(
                'inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-md font-medium transition-[background-color,color,box-shadow,scale] duration-150 active:scale-[0.96]',
                'has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand',
                channel === c
                  ? 'bg-brand-strong text-on-brand'
                  : 'bg-surface text-ink shadow-[inset_0_0_0_1.5px_var(--color-hairline)] hover:bg-brand-50',
              )}
            >
              <input
                type="radio"
                name="channel"
                value={c}
                checked={channel === c}
                onChange={() => setChannel(c)}
                className="sr-only"
              />
              {CHANNEL_LABELS[c]}
            </label>
          ))}
        </div>
      </fieldset>

      {create.isError && !create.isPending && (
        <InlineError
          error={create.error}
          onRetry={isClientError(create.error) ? undefined : send}
        />
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" block loading={create.isPending}>
          Mở hồ sơ
        </Button>
        <Button variant="ghost" block onClick={onCancel} disabled={create.isPending}>
          Để sau
        </Button>
      </div>
    </form>
  )
}
