import { PhoneCallIcon } from '@phosphor-icons/react'
import { splitPhones } from '../../lib/phone'

/** Nút "Gọi ..." cho mỗi số điện thoại có trong câu. Bấm vào mở trình quay số, chưa gọi ngay. */
export function CallButtons({ text }: { text: string }) {
  const seen = new Set<string>()
  const phones = splitPhones(text).flatMap((p) => {
    if (p.kind !== 'phone' || seen.has(p.tel)) return []
    seen.add(p.tel)
    return [p]
  })
  if (phones.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {phones.map((p) => (
        <a
          key={p.tel}
          href={`tel:${p.tel}`}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full bg-brand-50 pr-4 pl-3 text-md font-semibold text-brand-strong tabular-nums shadow-[inset_0_0_0_1.5px_var(--color-brand-200)] transition-[background-color,scale] duration-150 hover:bg-brand-100 active:scale-[0.96]"
        >
          <PhoneCallIcon aria-hidden className="size-5" weight="duotone" />
          Gọi {p.text}
        </a>
      ))}
    </div>
  )
}
