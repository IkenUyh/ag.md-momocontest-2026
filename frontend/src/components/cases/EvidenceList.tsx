import {
  ImageIcon,
  LinkIcon,
  QrCodeIcon,
  TextAaIcon,
  type Icon as PhIcon,
} from '@phosphor-icons/react'
import { apiAssetUrl } from '../../api/client'
import type { Evidence, EvidenceKind } from '../../api/types'
import { formatDateTime } from '../../lib/format'
import { EVIDENCE_LABELS } from '../../lib/labels'

const ICONS: Record<EvidenceKind, PhIcon> = {
  image: ImageIcon,
  text: TextAaIcon,
  link: LinkIcon,
  qr: QrCodeIcon,
}

/** Danh sách bằng chứng đã thêm, mới nhất ở trên. */
export function EvidenceList({ items }: { items: Evidence[] }) {
  if (items.length === 0) return null
  const sorted = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at))

  return (
    <section aria-labelledby="bang-chung" className="flex flex-col gap-3">
      <h2 id="bang-chung" className="text-lg font-bold text-brand-900 tabular-nums">
        Bằng chứng đã thêm ({items.length})
      </h2>
      <ul className="flex flex-col divide-y divide-hairline rounded-[20px] bg-surface shadow-card">
        {sorted.map((ev) => {
          const Icon = ICONS[ev.kind]
          return (
            <li key={ev.id} className="flex gap-3 p-4">
              {ev.kind === 'image' && ev.image_stored && ev.preview ? (
                <img
                  src={apiAssetUrl(ev.preview)}
                  alt={`Ảnh chụp cuộc trò chuyện, thêm lúc ${formatDateTime(ev.created_at)}`}
                  className="size-14 shrink-0 rounded-[10px] object-cover outline outline-1 -outline-offset-1 outline-black/10"
                />
              ) : (
                <span className="grid size-14 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand-strong">
                  <Icon aria-hidden className="size-7" weight="duotone" />
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-md font-semibold">
                  {EVIDENCE_LABELS[ev.kind]}
                  <span className="font-normal text-ink-muted tabular-nums">
                    {' '}
                    · {formatDateTime(ev.created_at)}
                  </span>
                </p>
                <p className="text-md break-words text-ink-muted">
                  {ev.kind === 'image'
                    ? ev.image_stored
                      ? 'Ảnh đã lưu trong hồ sơ.'
                      : 'AI đã đọc xong. Ảnh không được lưu theo lựa chọn của bạn.'
                    : ev.preview}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
