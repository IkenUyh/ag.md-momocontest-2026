import { useEffect, useState } from 'react'
import {
  BankIcon,
  CheckCircleIcon,
  GlobeHemisphereWestIcon,
  PhoneIcon,
  PlusCircleIcon,
  ShieldWarningIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react'
import type { LookupKind, LookupLinkCheck, LookupResponse } from '../../api/types'
import { formatDateTime } from '../../lib/format'
import { ButtonLink } from '../ui/Button'
import { InlineError } from '../ui/InlineError'
import { RiskBadge } from '../ui/RiskBadge'
import { Skeleton } from '../ui/Skeleton'

type LookupResultCardProps = {
  query: string
  data?: LookupResponse
  isLoading: boolean
  error: unknown
  isValidationError: boolean
  onRetry: () => void
}

const KIND_META: Record<LookupKind, { label: string; Icon: typeof PhoneIcon }> = {
  phone: { label: 'Số điện thoại', Icon: PhoneIcon },
  account: { label: 'Số tài khoản', Icon: BankIcon },
  link: { label: 'Đường link', Icon: GlobeHemisphereWestIcon },
}

const THREAT_LABELS: Record<string, string> = {
  MALWARE: 'Mã độc (MALWARE)',
  SOCIAL_ENGINEERING: 'Lừa đảo giả mạo (SOCIAL_ENGINEERING)',
  UNWANTED_SOFTWARE: 'Phần mềm không mong muốn (UNWANTED_SOFTWARE)',
  POTENTIALLY_HARMFUL_APPLICATION: 'Ứng dụng có hại (POTENTIALLY_HARMFUL_APPLICATION)',
  APK_MALWARE: 'Tệp cài đặt .apk ngoài kho ứng dụng',
  IP_ADDRESS_URL: 'Đường link dùng địa chỉ IP trần',
  IMPERSONATION: 'Tên miền nhái tổ chức chính thức',
  URL_SHORTENER: 'Link rút gọn che trang đích',
}

function sourceLabel(source: LookupLinkCheck['source']): string {
  return source === 'google_safe_browsing' ? 'Google Safe Browsing' : 'Luật cục bộ'
}

export function LookupResultCard({
  query,
  data,
  isLoading,
  error,
  isValidationError,
  onRetry,
}: LookupResultCardProps) {
  if (!query || isValidationError) return null

  if (isLoading) {
    return (
      <section
        aria-live="polite"
        aria-busy="true"
        className="rounded-[20px] bg-surface p-4 shadow-card"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="h-24 w-full rounded-[14px]" />
          <p className="text-md font-medium">
            <span
              className="t-shimmer"
              data-text="Đang kiểm tra dữ liệu và đường link..."
            >
              Đang kiểm tra dữ liệu và đường link...
            </span>
          </p>
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section aria-live="polite">
        <InlineError error={error} onRetry={onRetry} />
      </section>
    )
  }

  if (!data) return null

  return <LookupResultPanel key={`${query}:${data.normalized}`} data={data} />
}

function LookupResultPanel({ data }: { data: LookupResponse }) {
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setRevealed(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const { label: kindLabel, Icon: KindIcon } = KIND_META[data.kind]
  const linkCheck = data.link_check
  const isBadLink = linkCheck?.verdict === 'dangerous' || linkCheck?.verdict === 'suspicious'
  const isSafeLink = linkCheck?.verdict === 'safe'

  return (
    <section
      aria-live="polite"
      className="t-panel-slide flex flex-col gap-3.5 rounded-[20px] bg-surface p-4 shadow-card"
      data-open={revealed ? 'true' : 'false'}
    >
      {/* Tóm tắt thực thể đã chuẩn hóa và che bớt */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand">
            <KindIcon aria-hidden className="size-5" weight="duotone" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-muted">{kindLabel}</p>
            <p className="truncate text-base font-bold text-ink tabular-nums">{data.normalized}</p>
          </div>
        </div>
        {data.last_seen_at && (
          <p className="text-xs text-ink-muted tabular-nums">
            Gần nhất: {formatDateTime(data.last_seen_at)}
          </p>
        )}
      </div>

      {/* Trạng thái 3: Link độc hoặc đáng ngờ */}
      {isBadLink && linkCheck && (
        <div
          className={
            linkCheck.verdict === 'dangerous'
              ? 'flex flex-col gap-2.5 rounded-[12px] bg-danger-soft p-3.5'
              : 'flex flex-col gap-2.5 rounded-[12px] bg-check-soft p-3.5'
          }
        >
          <RiskBadge
            level={linkCheck.verdict === 'dangerous' ? 'danger' : 'check'}
            size="lg"
            label={
              linkCheck.verdict === 'dangerous'
                ? 'Link độc hại, không nên mở'
                : 'Link rút gọn, cần cẩn thận'
            }
            className="self-start"
          />

          <dl className="grid grid-cols-1 gap-1.5 text-md">
            {linkCheck.threat_type && (
              <div className="flex flex-wrap gap-x-2">
                <dt className="font-semibold text-ink">Mối đe dọa:</dt>
                <dd className="font-medium text-danger">
                  {THREAT_LABELS[linkCheck.threat_type] ?? linkCheck.threat_type}
                </dd>
              </div>
            )}
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-semibold text-ink">Nguồn kiểm tra:</dt>
              <dd className="font-medium text-ink">{sourceLabel(linkCheck.source)}</dd>
            </div>
          </dl>

          <p className="text-md text-ink">{linkCheck.reason}</p>
        </div>
      )}

      {/* Trạng thái 2: Đã xuất hiện trong N hồ sơ nghi vấn */}
      {data.seen_in_cases > 0 && (
        <div
          className={
            data.risk_level === 'danger'
              ? 'flex flex-col gap-3 rounded-[12px] bg-danger-soft p-3.5'
              : 'flex flex-col gap-3 rounded-[12px] bg-check-soft p-3.5'
          }
        >
          <div className="flex items-start gap-2.5">
            <ShieldWarningIcon
              aria-hidden
              className={
                data.risk_level === 'danger'
                  ? 'mt-0.5 size-6 shrink-0 text-danger'
                  : 'mt-0.5 size-6 shrink-0 text-check'
              }
              weight="fill"
            />
            <div className="flex flex-col gap-1">
              <p
                className={
                  data.risk_level === 'danger'
                    ? 'text-lg font-bold text-danger tabular-nums'
                    : 'text-lg font-bold text-check tabular-nums'
                }
              >
                Có trong {data.seen_in_cases} hồ sơ nghi vấn
              </p>
              <p className="text-md text-ink">
                Số liệu tổng hợp ẩn danh từ các hồ sơ do người dùng tạo trên hệ thống.
              </p>
            </div>
          </div>

          {data.scenarios.length > 0 && (
            <ul className="flex flex-col gap-2">
              {data.scenarios.map((s) => (
                <li
                  key={s.id ?? s.name}
                  className="flex flex-col gap-1 rounded-[8px] bg-surface/90 px-3 py-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-ink">{s.name}</span>
                    <span className="shrink-0 text-xs font-semibold text-ink-muted tabular-nums">
                      {s.count} hồ sơ
                    </span>
                  </div>
                  {s.furthest_step && (
                    <p className="text-sm text-ink-muted tabular-nums">
                      Bước xa nhất: Bước {s.furthest_step.index}/{s.furthest_step.total} (
                      {s.furthest_step.name})
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <ButtonLink
            to="/cases?new=1"
            variant={data.risk_level === 'danger' ? 'danger' : 'primary'}
            block
            icon={<PlusCircleIcon aria-hidden className="size-5" weight="bold" />}
          >
            Tạo hồ sơ để AI xem đoạn chat
          </ButtonLink>
        </div>
      )}

      {/* Trạng thái 1: Chưa thấy trong hồ sơ nghi vấn nào */}
      {data.seen_in_cases === 0 && !isBadLink && (
        <div className="flex flex-col gap-3 rounded-[12px] bg-ground p-3.5">
          {isSafeLink && linkCheck ? (
            <div className="flex items-start gap-2.5">
              <CheckCircleIcon
                aria-hidden
                className="mt-0.5 size-6 shrink-0 text-safe"
                weight="fill"
              />
              <div className="flex flex-col gap-1">
                <p className="text-base font-bold text-safe">
                  Tên miền chính thức, chưa thấy trong hồ sơ nghi vấn nào
                </p>
                <p className="text-md text-ink-muted">
                  {linkCheck.reason} Nguồn: {sourceLabel(linkCheck.source)}.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <WarningCircleIcon
                aria-hidden
                className="mt-0.5 size-6 shrink-0 text-info"
                weight="fill"
              />
              <div className="flex flex-col gap-1">
                <p className="text-base font-bold text-ink">Chưa thấy trong hồ sơ nghi vấn nào</p>
                <p className="text-md text-ink-muted">
                  Tài khoản hoặc số điện thoại mới của kẻ gian thường chưa ai báo cáo, nên bạn vẫn
                  cần cẩn thận trước khi chuyển tiền.
                </p>
                {linkCheck && (
                  <p className="text-sm text-ink-muted">
                    Kiểm tra link ({sourceLabel(linkCheck.source)}): {linkCheck.reason}
                  </p>
                )}
              </div>
            </div>
          )}

          <ButtonLink
            to="/cases?new=1"
            variant="secondary"
            block
            icon={<PlusCircleIcon aria-hidden className="size-5" weight="bold" />}
          >
            Tạo hồ sơ để AI xem đoạn chat
          </ButtonLink>
        </div>
      )}

      {/* Nếu là link độc nhưng chưa nằm trong hồ sơ nào, vẫn có nút tạo hồ sơ */}
      {data.seen_in_cases === 0 && isBadLink && (
        <ButtonLink
          to="/cases?new=1"
          variant="danger"
          block
          icon={<PlusCircleIcon aria-hidden className="size-5" weight="bold" />}
        >
          Tạo hồ sơ để AI xem đoạn chat
        </ButtonLink>
      )}
    </section>
  )
}
