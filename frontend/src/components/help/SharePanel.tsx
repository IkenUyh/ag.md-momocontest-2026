import {
  ArrowClockwiseIcon,
  CheckIcon,
  CopyIcon,
  ShareNetworkIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react'
import { useCreateShare } from '../../api/queries'
import { formatTimeAndDate } from '../../lib/format'
import { useCopy } from '../../lib/useCopy'
import { Button } from '../ui/Button'
import { DemoBadge } from '../ui/DemoMark'
import { InlineError } from '../ui/InlineError'

type Props = {
  caseId: string
  heading?: string
  intro?: string
  /** Chữ trên nút tạo link */
  ctaLabel?: string
  /** Lời nhắn đi kèm khi gửi qua bảng chia sẻ của điện thoại */
  shareText?: string
  /** Tắt biểu tượng trên nút tạo link khi nhãn dài, để nút giữ một dòng ở màn 360 px */
  ctaIcon?: boolean
  /** Đánh dấu link chia sẻ tạo từ hồ sơ mẫu */
  isDemo?: boolean
}

/** Tạo link tóm tắt gửi người thân. Link không có ảnh, số tài khoản hay số điện thoại. */
export function SharePanel({
  caseId,
  heading = 'Báo cho người thân',
  intro = 'Gửi link tóm tắt để người nhà biết chuyện và giúp bạn. Link không có ảnh, số tài khoản hay số điện thoại, và tự hết hạn sau 7 ngày.',
  ctaLabel = 'Tạo link cho người thân',
  shareText = 'Mình vừa gặp chuyện đáng ngờ, bạn xem giúp mình tóm tắt này nhé.',
  ctaIcon = true,
  isDemo = false,
}: Props) {
  const share = useCreateShare(caseId)
  const { copied, failed, copy } = useCopy()
  const link = share.data
  const canNativeShare = typeof navigator !== 'undefined' && 'share' in navigator
  const headingId = `chia-se-${caseId}`

  async function nativeShare() {
    if (!link) return
    try {
      await navigator.share({
        title: 'Nhờ xem giúp chuyện đáng ngờ',
        text: shareText,
        url: link.url,
      })
    } catch {
      // Người dùng đóng bảng chia sẻ thì thôi
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-[20px] bg-[linear-gradient(135deg,var(--color-brand-50),var(--color-brand-100))] p-4 shadow-card ring-1 ring-brand-200/70"
    >
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-bold text-brand-900">
        <UsersThreeIcon aria-hidden className="size-6 text-brand-strong" weight="duotone" />
        {heading}
      </h2>
      <p className="text-md text-brand-900">{intro}</p>

      {link ? (
        <>
          {isDemo && <DemoBadge className="self-start" />}
          <p className="rounded-[12px] bg-surface p-3 text-md font-medium break-all shadow-card">
            {link.url}
          </p>
          <p className="text-md text-ink-muted tabular-nums">
            Hết hạn lúc {formatTimeAndDate(link.expires_at)}
          </p>
          {failed && (
            <p role="alert" className="rounded-[12px] bg-check-soft px-4 py-3 text-md text-check">
              Máy chưa cho chép tự động. Bạn nhấn giữ vào link ở trên để chép.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {/* Hai nút chung một hàng, bớt lề trong để chữ không gãy dòng ở màn 360 px */}
            <Button
              variant="secondary"
              className="px-3!"
              onClick={() => copy(link.url)}
              icon={
                copied ? (
                  <CheckIcon aria-hidden className="size-5" weight="bold" />
                ) : (
                  <CopyIcon aria-hidden className="size-5" weight="bold" />
                )
              }
            >
              <span aria-live="polite">{copied ? 'Đã chép' : 'Chép link'}</span>
            </Button>
            {canNativeShare ? (
              <Button
                className="px-3!"
                onClick={nativeShare}
                icon={<ShareNetworkIcon aria-hidden className="size-5" weight="bold" />}
              >
                Gửi
              </Button>
            ) : (
              <a
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-tap items-center justify-center rounded-lg font-semibold text-brand-strong underline underline-offset-4"
              >
                Xem thử
              </a>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Nút chính đổi thành "Thử lại" nên khối lỗi không cần nút riêng */}
          {share.isError && !share.isPending && <InlineError error={share.error} />}
          <Button
            block
            loading={share.isPending}
            onClick={() => share.mutate()}
            icon={
              share.isError ? (
                <ArrowClockwiseIcon aria-hidden className="size-5" weight="bold" />
              ) : ctaIcon ? (
                <ShareNetworkIcon aria-hidden className="size-5" weight="bold" />
              ) : null
            }
          >
            {share.isError ? 'Thử lại' : ctaLabel}
          </Button>
        </>
      )}
    </section>
  )
}
