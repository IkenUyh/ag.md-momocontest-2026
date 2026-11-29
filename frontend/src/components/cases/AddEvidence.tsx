import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  CheckIcon,
  ImageIcon,
  LinkIcon,
  QrCodeIcon,
  TextAaIcon,
  UploadSimpleIcon,
  type Icon as PhIcon,
} from '@phosphor-icons/react'
import { isClientError, isImageError } from '../../api/client'
import { useAddEvidence } from '../../api/queries'
import type { AddEvidenceInput, EvidenceKind } from '../../api/types'
import { cn } from '../../lib/cn'
import { compressImage } from '../../lib/image'
import { decodeQr } from '../../lib/qr'
import { Button } from '../ui/Button'
import { InlineError } from '../ui/InlineError'
import { inputClasses, labelClasses } from '../ui/fieldClasses'

const KINDS: { kind: EvidenceKind; label: string; Icon: PhIcon }[] = [
  { kind: 'image', label: 'Ảnh chụp', Icon: ImageIcon },
  { kind: 'text', label: 'Văn bản', Icon: TextAaIcon },
  { kind: 'link', label: 'Link', Icon: LinkIcon },
  { kind: 'qr', label: 'Mã QR', Icon: QrCodeIcon },
]

const MAX_BYTES = 10 * 1024 * 1024

type Props = { caseId: string; onAdded: () => void }

export function AddEvidence({ caseId, onAdded }: Props) {
  const add = useAddEvidence(caseId)
  const [kind, setKind] = useState<EvidenceKind>('image')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [storeImage, setStoreImage] = useState(false)
  const [text, setText] = useState('')
  const [link, setLink] = useState('')
  const [qr, setQr] = useState('')
  const [qrReading, setQrReading] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const qrFileRef = useRef<HTMLInputElement>(null)
  const ids = useId()

  // Giải phóng URL xem trước khi đổi ảnh hoặc rời trang
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  function reset() {
    setFile(null)
    setPreview(null)
    setStoreImage(false)
    setText('')
    setLink('')
    setQr('')
    setProblem(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function pickImage(f: File | undefined) {
    setProblem(null)
    add.reset()
    if (!f) return
    // Thu nhỏ ảnh trước khi gửi. Ảnh HEIC hay định dạng khác cũng được đổi sang JPEG ở đây.
    setPreparing(true)
    try {
      const small = await compressImage(f)
      if (small.size > MAX_BYTES) {
        setProblem('Ảnh lớn quá 10 MB. Bạn chụp lại hoặc cắt bớt ảnh nhé.')
        return
      }
      setFile(small)
      setPreview(URL.createObjectURL(small))
    } catch {
      setProblem('Không mở được ảnh này. Bạn chọn ảnh chụp màn hình dạng JPG hoặc PNG nhé.')
    } finally {
      setPreparing(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function pickQrImage(f: File | undefined) {
    setProblem(null)
    if (!f) return
    setQrReading(true)
    try {
      const content = await decodeQr(f)
      if (content) setQr(content)
      else setProblem('Không tìm thấy mã QR trong ảnh. Bạn chụp rõ hơn hoặc gõ nội dung bên dưới.')
    } catch {
      setProblem('Không mở được ảnh này. Bạn thử ảnh khác nhé.')
    } finally {
      setQrReading(false)
      if (qrFileRef.current) qrFileRef.current.value = ''
    }
  }

  function buildInput(): AddEvidenceInput | string {
    switch (kind) {
      case 'image':
        return file
          ? { kind, file, store_image: storeImage }
          : 'Bạn chọn một ảnh chụp màn hình trước nhé.'
      case 'text':
        return text.trim()
          ? { kind, content: text.trim() }
          : 'Bạn dán hoặc gõ lại tin nhắn trước nhé.'
      case 'link':
        return link.trim() ? { kind, content: link.trim() } : 'Bạn dán đường link vào ô trên nhé.'
      case 'qr':
        return qr.trim()
          ? { kind, content: qr.trim() }
          : 'Bạn chọn ảnh mã QR hoặc gõ nội dung mã nhé.'
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (add.isPending || preparing || qrReading) return
    const input = buildInput()
    if (typeof input === 'string') {
      setProblem(input)
      return
    }
    setProblem(null)
    send(input)
  }

  // Lỗi thì form giữ nguyên ảnh, chữ, link đã nhập. "Thử lại" gửi lại đúng bằng chứng đó.
  function send(input: AddEvidenceInput) {
    add.mutate(input, {
      onSuccess: () => {
        reset()
        onAdded()
      },
    })
  }

  const busy = add.isPending

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-raised"
    >
      <div
        role="radiogroup"
        aria-label="Loại bằng chứng"
        className="grid grid-cols-4 gap-1.5 rounded-[14px] bg-ground p-1.5"
      >
        {KINDS.map(({ kind: k, label, Icon }) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            disabled={busy}
            onClick={() => {
              setKind(k)
              setProblem(null)
              add.reset()
            }}
            className={cn(
              'flex min-h-16 flex-col items-center justify-center gap-1 rounded-[8px] px-1 text-sm font-medium transition-[background-color,color,box-shadow,scale] duration-150 active:scale-[0.96]',
              kind === k
                ? 'bg-surface text-brand-strong shadow-card'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            <Icon aria-hidden className="size-6" weight={kind === k ? 'duotone' : 'regular'} />
            {label}
          </button>
        ))}
      </div>

      {kind === 'image' && (
        <div className="flex flex-col gap-3">
          <input
            ref={fileRef}
            id={`${ids}-file`}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => void pickImage(e.target.files?.[0])}
            disabled={busy || preparing}
          />
          {preview ? (
            <div className="flex items-center gap-3 rounded-[12px] bg-ground p-3">
              <img
                src={preview}
                alt="Ảnh bạn vừa chọn"
                className="h-24 w-16 shrink-0 rounded-[8px] object-cover outline outline-1 -outline-offset-1 outline-black/10"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="truncate text-md font-medium">{file?.name}</p>
                {file && (
                  <p className="text-md text-ink-muted tabular-nums">
                    {new Intl.NumberFormat('vi-VN').format(
                      Math.max(1, Math.round(file.size / 1024)),
                    )}{' '}
                    KB
                  </p>
                )}
                <label
                  htmlFor={`${ids}-file`}
                  className="inline-flex min-h-11 cursor-pointer items-center self-start font-semibold text-brand-strong underline underline-offset-4"
                >
                  Chọn ảnh khác
                </label>
              </div>
            </div>
          ) : (
            <label
              htmlFor={`${ids}-file`}
              className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-[12px] border-2 border-dashed border-brand-200 bg-brand-50 p-4 text-center transition-[background-color] duration-150 hover:bg-brand-100 has-focus-visible:outline-3 has-focus-visible:outline-brand"
            >
              <UploadSimpleIcon aria-hidden className="size-8 text-brand-strong" weight="duotone" />
              <span className="font-semibold text-brand-900">
                {preparing ? 'Đang chuẩn bị ảnh...' : 'Chọn ảnh chụp màn hình cuộc chat'}
              </span>
              <span className="text-md text-ink-muted">
                Ảnh được thu nhỏ trên máy bạn trước khi gửi
              </span>
            </label>
          )}

          {/* Đồng ý lưu ảnh: mặc định không lưu */}
          <label className="flex min-h-12 cursor-pointer gap-3 rounded-[12px] p-3 shadow-[inset_0_0_0_1.5px_var(--color-hairline)] has-checked:bg-brand-50 has-checked:shadow-[inset_0_0_0_1.5px_var(--color-brand-300)] has-focus-visible:outline-3 has-focus-visible:outline-brand">
            <input
              type="checkbox"
              checked={storeImage}
              onChange={(e) => setStoreImage(e.target.checked)}
              disabled={busy}
              className="sr-only"
            />
            <span
              aria-hidden
              className={cn(
                'mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm text-on-brand transition-[background-color,box-shadow] duration-150',
                storeImage
                  ? 'bg-brand'
                  : 'bg-surface shadow-[inset_0_0_0_2px_var(--color-ink-muted)]',
              )}
            >
              {storeImage && <CheckIcon className="size-4" weight="bold" />}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">Lưu ảnh này vào hồ sơ</span>
              <span className="text-md text-ink-muted">
                Không chọn thì ảnh đọc xong bỏ đi, không lưu. Có lưu thì ảnh tự xóa sau 30 ngày.
              </span>
            </span>
          </label>
        </div>
      )}

      {kind === 'text' && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-text`} className={labelClasses}>
            Tin nhắn của người lạ
          </label>
          <textarea
            id={`${ids}-text`}
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Dán hoặc gõ lại tin nhắn ở đây"
            disabled={busy}
            className={cn(inputClasses, 'resize-y')}
          />
        </div>
      )}

      {kind === 'link' && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-link`} className={labelClasses}>
            Đường link người đó gửi
          </label>
          <input
            id={`${ids}-link`}
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://..."
            disabled={busy}
            className={inputClasses}
          />
          <p className="text-md text-ink-muted">
            Đừng bấm mở link. Bạn nhấn giữ vào link, chọn sao chép rồi dán vào đây.
          </p>
        </div>
      )}

      {kind === 'qr' && (
        <div className="flex flex-col gap-3">
          <input
            ref={qrFileRef}
            id={`${ids}-qr-file`}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => pickQrImage(e.target.files?.[0])}
            disabled={busy || qrReading}
          />
          <label
            htmlFor={`${ids}-qr-file`}
            className="flex min-h-24 cursor-pointer items-center justify-center gap-3 rounded-[12px] border-2 border-dashed border-brand-200 bg-brand-50 p-4 text-center transition-[background-color] duration-150 hover:bg-brand-100 has-focus-visible:outline-3 has-focus-visible:outline-brand"
          >
            <QrCodeIcon
              aria-hidden
              className="size-8 shrink-0 text-brand-strong"
              weight="duotone"
            />
            <span className="font-semibold text-brand-900">
              {qrReading ? 'Đang đọc mã QR...' : 'Chọn ảnh có mã QR'}
            </span>
          </label>
          <p className="text-md text-ink-muted">
            Mã được đọc ngay trên máy. Chỉ nội dung mã được gửi đi.
          </p>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${ids}-qr`} className={labelClasses}>
              Nội dung mã QR
            </label>
            <input
              id={`${ids}-qr`}
              value={qr}
              onChange={(e) => setQr(e.target.value)}
              placeholder="Tự điền sau khi đọc ảnh, hoặc gõ vào đây"
              autoCapitalize="none"
              disabled={busy}
              className={cn(inputClasses, 'break-all')}
            />
          </div>
        </div>
      )}

      {problem && (
        <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-md text-danger">
          {problem}
        </p>
      )}
      {add.isError && !busy && (
        <InlineError
          error={add.error}
          onRetry={
            isImageError(add.error) || isClientError(add.error) || !add.variables
              ? undefined
              : () => send(add.variables!)
          }
          retryLabel="Gửi lại"
          action={
            isImageError(add.error)
              ? { label: 'Chọn ảnh khác', onClick: () => fileRef.current?.click() }
              : undefined
          }
        />
      )}

      {busy ? (
        <div
          role="status"
          className="flex flex-col items-center gap-1 rounded-[12px] bg-brand-50 px-4 py-4 text-center"
        >
          <span className="t-shimmer text-lg font-semibold" data-text="AI đang đọc bằng chứng">
            AI đang đọc bằng chứng
          </span>
          <span className="text-md text-ink-muted">
            Có thể mất đến 1 phút. Bạn giữ màn hình này nhé.
          </span>
        </div>
      ) : (
        <Button type="submit" size="lg" block disabled={preparing || qrReading}>
          Gửi cho AI đọc
        </Button>
      )}
    </form>
  )
}
