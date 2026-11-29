import { useId, useState } from 'react'
import { PencilSimpleIcon, PhoneCallIcon, UsersThreeIcon } from '@phosphor-icons/react'
import type { IsolationAlert } from '../../api/types'
import { cn } from '../../lib/cn'
import {
  loadTrustedContact,
  saveTrustedContact,
  telHref,
  type TrustedContact,
} from '../../lib/trustedContact'
import { buttonClasses } from '../ui/buttonClasses'
import { inputClasses, labelClasses } from '../ui/fieldClasses'
import { Button } from '../ui/Button'

function Lead({ alert }: { alert: IsolationAlert }) {
  if (alert.reason === 'message' && alert.quote) {
    return (
      <p>
        Họ dặn bạn: <q className="font-semibold">{alert.quote}</q>
      </p>
    )
  }
  if (alert.reason === 'answer' && alert.quote) {
    return (
      <p>
        Bạn vừa trả lời: <q className="font-semibold">{alert.quote}</q>
      </p>
    )
  }
  return (
    <p>
      Hồ sơ đã tới{' '}
      {alert.step ? (
        <span className="font-semibold">
          bước {alert.step.index}/{alert.step.total}: {alert.step.name}
        </span>
      ) : (
        'bước kẻ gian hay dặn giữ bí mật'
      )}
      .
    </p>
  )
}

/**
  Hiện khi kẻ gian đang cô lập nạn nhân (dặn giữ bí mật, cấm báo người nhà).
  Gợi ý gọi một người thân trước khi chuyển tiền. Số người thân chỉ lưu trên máy này.
*/
export function CallRelativeCard({
  alert,
  className,
}: {
  alert: IsolationAlert
  className?: string
}) {
  const [contact, setContact] = useState<TrustedContact | null>(() => loadTrustedContact())
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(contact?.name ?? '')
  const [phone, setPhone] = useState(contact?.phone ?? '')
  const nameId = useId()
  const phoneId = useId()
  const digits = phone.replace(/\D/g, '')
  const valid = digits.length >= 9 && digits.length <= 12

  const save = () => {
    const c = { name: name.trim(), phone: phone.trim() }
    saveTrustedContact(c)
    setContact(c)
    setEditing(false)
  }

  return (
    <section
      aria-labelledby="goi-nguoi-than"
      className={cn(
        'flex flex-col gap-3 rounded-[20px] bg-danger-soft p-4 text-ink shadow-card',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-danger">
          <UsersThreeIcon aria-hidden className="size-6" weight="duotone" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 id="goi-nguoi-than" className="text-lg font-semibold text-danger-strong">
            Họ đang tách bạn khỏi người thân
          </h2>
          <Lead alert={alert} />
          <p className="text-md">
            Kẻ gian dặn giữ bí mật để không ai kịp cản bạn chuyển tiền. Công an, viện kiểm sát hay
            ngân hàng thật không bao giờ cấm bạn kể với gia đình.
          </p>
        </div>
      </div>

      {contact && !editing ? (
        <div className="flex flex-col gap-2">
          <a
            href={telHref(contact.phone)}
            className={buttonClasses({ variant: 'danger', size: 'lg', block: true })}
          >
            <PhoneCallIcon aria-hidden className="size-6" weight="fill" />
            Gọi {contact.name || contact.phone} trước khi chuyển
          </a>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 text-md font-medium text-danger-strong underline underline-offset-4"
          >
            <PencilSimpleIcon aria-hidden className="size-4" />
            Đổi người thân
          </button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3 rounded-lg bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) save()
          }}
        >
          <p className="text-md font-semibold">Bạn muốn gọi ai trước khi chuyển?</p>
          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className={labelClasses}>
              Tên gọi
            </label>
            <input
              id={nameId}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: con gái, anh Hai"
              maxLength={30}
              className={inputClasses}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={phoneId} className={labelClasses}>
              Số điện thoại
            </label>
            <input
              id={phoneId}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="tel"
              placeholder="0900 000 000"
              className={inputClasses}
            />
          </div>
          <Button type="submit" variant="danger" block disabled={!valid}>
            Lưu số này
          </Button>
          <p className="text-md text-ink-muted">Số chỉ lưu trên máy này, không gửi đi đâu.</p>
          {contact && (
            <Button variant="ghost" block onClick={() => setEditing(false)}>
              Giữ người cũ
            </Button>
          )}
        </form>
      )}
    </section>
  )
}
