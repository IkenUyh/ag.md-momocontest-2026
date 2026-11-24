import { CheckIcon, CopyIcon, ShareNetworkIcon, UsersThreeIcon } from '@phosphor-icons/react'
import { useCreateShare } from '../../api/queries'
import { formatDateTime } from '../../lib/format'
import { useCopy } from '../../lib/useCopy'
import { Button } from '../ui/Button'

/** Tạo link tóm tắt gửi người thân. Link không có ảnh, số tài khoản hay số điện thoại. */
export function SharePanel({ caseId }: { caseId: string }) {
  const share = useCreateShare(caseId)
  const { copied, copy } = useCopy()
  const link = share.data
  const canNativeShare = typeof navigator !== 'undefined' && 'share' in navigator

  async function nativeShare() {
    if (!link) return
    try {
      await navigator.share({
        title: 'Nhờ xem giúp cuộc trò chuyện đáng ngờ',
        text: 'Mình vừa gặp chuyện đáng ngờ, bạn xem giúp mình tóm tắt này nhé.',
        url: link.url,
      })
    } catch {
      // Người dùng đóng bảng chia sẻ thì thôi
    }
  }

  return (
    <section
      aria-labelledby="bao-nguoi-than"
      className="flex flex-col gap-3 rounded-xl bg-[linear-gradient(135deg,var(--color-brand-50),var(--color-brand-100))] p-4"
    >
      <h2
        id="bao-nguoi-than"
        className="flex items-center gap-2 text-lg font-semibold text-brand-900"
      >
        <UsersThreeIcon aria-hidden className="size-6 text-brand-strong" weight="duotone" />
        Báo cho người thân
      </h2>
      <p className="text-md text-brand-900">
        Gửi link tóm tắt để người nhà biết chuyện và giúp bạn. Link không có ảnh, số tài khoản hay
        số điện thoại, và tự hết hạn sau 7 ngày.
      </p>

      {link ? (
        <>
          <p className="rounded-lg bg-surface p-3 text-md font-medium break-all shadow-card">
            {link.url}
          </p>
          <p className="text-md text-ink-muted">Hết hạn lúc {formatDateTime(link.expires_at)}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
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
          {share.isError && (
            <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-md text-danger">
              {share.error.message}
            </p>
          )}
          <Button
            block
            loading={share.isPending}
            onClick={() => share.mutate()}
            icon={<ShareNetworkIcon aria-hidden className="size-5" weight="bold" />}
          >
            Tạo link cho người thân
          </Button>
        </>
      )}
    </section>
  )
}
