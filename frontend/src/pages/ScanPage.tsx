import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeftIcon,
  CameraSlashIcon,
  HeadsetIcon,
  HouseIcon,
  ImagesIcon,
  MagnifyingGlassIcon,
  SparkleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { classifyQrPayload, decodeQr, decodeQrFromVideo } from '../lib/qr'

type CameraState = 'starting' | 'ready' | 'denied' | 'insecure' | 'unavailable'

const SCAN_INTERVAL_MS = 280

export default function ScanPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimerRef = useRef<number | null>(null)
  const handlingRef = useRef(false)

  const [camState, setCamState] = useState<CameraState>('starting')
  const [camAttempt, setCamAttempt] = useState(0)
  const [fileBusy, setFileBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [plainTextQr, setPlainTextQr] = useState<string | null>(null)

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current)
      scanTimerRef.current = null
    }
    const stream = streamRef.current
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  const handleDecoded = useCallback(
    (raw: string) => {
      if (handlingRef.current) return
      const payload = classifyQrPayload(raw)

      if (payload.kind === 'link') {
        handlingRef.current = true
        stopCamera()
        navigate(`/lookup?q=${encodeURIComponent(payload.url)}`)
        return
      }

      if (payload.kind === 'vietqr') {
        handlingRef.current = true
        stopCamera()
        const sp = new URLSearchParams()
        sp.set('from', 'qr')
        sp.set('account', payload.data.account)
        sp.set('bank', payload.data.bin)
        if (payload.data.amount !== undefined) sp.set('amount', String(payload.data.amount))
        if (payload.data.note) sp.set('note', payload.data.note)
        if (payload.data.recipientName) sp.set('name', payload.data.recipientName)
        navigate(`/transfer?${sp.toString()}`)
        return
      }

      handlingRef.current = true
      stopCamera()
      setPlainTextQr(payload.text)
    },
    [navigate, stopCamera],
  )

  useEffect(() => {
    let cancelled = false
    let startTimeoutId: number | null = null
    handlingRef.current = false

    const clearStartTimeout = () => {
      if (startTimeoutId !== null) {
        window.clearTimeout(startTimeoutId)
        startTimeoutId = null
      }
    }

    async function startCamera() {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCamState('insecure')
        return
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCamState('unavailable')
        return
      }

      setCamState('starting')
      // Nếu trình duyệt treo không phản hồi hộp thoại quyền camera thì hiện hướng dẫn chọn ảnh
      startTimeoutId = window.setTimeout(() => {
        if (!cancelled && !streamRef.current) {
          setCamState('unavailable')
        }
      }, 2200)

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        clearStartTimeout()
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) {
          stopCamera()
          return
        }
        video.srcObject = stream
        await video.play().catch(() => {})
        if (cancelled) {
          stopCamera()
          return
        }
        setCamState('ready')

        const loop = async () => {
          if (cancelled || handlingRef.current) return
          const v = videoRef.current
          const c = canvasRef.current
          if (v && c && streamRef.current) {
            try {
              const raw = await decodeQrFromVideo(v, c)
              if (raw && !cancelled && !handlingRef.current) {
                handleDecoded(raw)
                return
              }
            } catch {
              // Bỏ qua khung hình đọc lỗi, thử tiếp ở khung sau
            }
          }
          if (!cancelled && !handlingRef.current) {
            scanTimerRef.current = window.setTimeout(() => void loop(), SCAN_INTERVAL_MS)
          }
        }
        scanTimerRef.current = window.setTimeout(() => void loop(), SCAN_INTERVAL_MS)
      } catch (err) {
        clearStartTimeout()
        if (cancelled) return
        if (
          err instanceof DOMException &&
          (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
        ) {
          setCamState('denied')
        } else {
          setCamState('unavailable')
        }
      }
    }

    void startCamera()

    const onPageHide = () => stopCamera()
    window.addEventListener('pagehide', onPageHide)
    return () => {
      cancelled = true
      clearStartTimeout()
      window.removeEventListener('pagehide', onPageHide)
      stopCamera()
    }
  }, [camAttempt, handleDecoded, stopCamera])

  async function handlePickImage(file: File | undefined) {
    if (!file) return
    setErrorMsg(null)
    setPlainTextQr(null)
    setFileBusy(true)
    try {
      const raw = await decodeQr(file)
      if (!raw) {
        setErrorMsg('Không tìm thấy mã QR trong ảnh này. Bạn thử chọn ảnh rõ hơn nhé.')
        return
      }
      handleDecoded(raw)
    } catch {
      setErrorMsg('Chưa đọc được tệp ảnh này. Bạn chọn ảnh PNG hoặc JPG khác nhé.')
    } finally {
      setFileBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function goBack() {
    stopCamera()
    if (location.key === 'default') navigate('/')
    else navigate(-1)
  }

  function retryScan() {
    setPlainTextQr(null)
    setErrorMsg(null)
    handlingRef.current = false
    setCamAttempt((n) => n + 1)
  }

  const fallbackText =
    camState === 'insecure'
      ? 'Trình duyệt chỉ bật camera khi chạy qua HTTPS. Bạn chọn ảnh có mã QR ở nút bên dưới để kiểm tra ngay.'
      : camState === 'denied'
        ? 'Bạn chưa cấp quyền dùng camera cho trang này. Hãy cho phép camera trong trình duyệt hoặc chọn ảnh QR ở nút bên dưới.'
        : camState === 'unavailable'
          ? 'Không mở được camera trên thiết bị này. Bạn dùng nút Chọn ảnh QR ở bên dưới để kiểm tra mã QR.'
          : null

  return (
    <div className="on-dark relative mx-auto flex min-h-dvh w-full max-w-app flex-col justify-between overflow-hidden bg-camera-bg text-white">
      {/* Camera nền toàn màn */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-label="Khung hình camera quét mã QR"
        className={
          camState === 'ready'
            ? 'absolute inset-0 size-full object-cover'
            : 'pointer-events-none absolute inset-0 size-full object-cover opacity-0'
        }
      />
      <canvas ref={canvasRef} className="hidden" aria-hidden />

      {/* Lớp tối dịu quanh khung ngắm để chữ trắng và viên thuốc hồng luôn nổi bật */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgb(18_13_20/0.16)_0%,rgb(18_13_20/0.72)_68%)]"
      />

      {/* Thanh đầu trang trên nền tối */}
      <header className="relative z-10 flex h-topbar items-center gap-2 px-3 pt-[env(safe-area-inset-top)]">
        <button
          type="button"
          onClick={goBack}
          aria-label="Quay lại"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-white/16 text-white backdrop-blur-md transition-[background-color,scale] duration-150 hover:bg-white/25 active:scale-[0.96]"
        >
          <ArrowLeftIcon aria-hidden className="size-6" weight="bold" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold tracking-[-0.01em] text-white">
          Quét mã QR
        </h1>
        <div className="ml-auto flex h-11 shrink-0 items-center rounded-full bg-white/16 px-0.5 text-white backdrop-blur-md">
          <Link
            to="/about"
            onClick={stopCamera}
            aria-label="Hỗ trợ và thông tin ứng dụng"
            className="grid size-11 place-items-center rounded-full transition-[background-color] duration-150 hover:bg-white/20"
          >
            <HeadsetIcon aria-hidden className="size-[1.375rem]" />
          </Link>
          <span aria-hidden className="h-5 w-px bg-white/30" />
          <Link
            to="/"
            onClick={stopCamera}
            aria-label="Về trang chủ"
            className="grid size-11 place-items-center rounded-full transition-[background-color] duration-150 hover:bg-white/20"
          >
            <HouseIcon aria-hidden className="size-[1.375rem]" />
          </Link>
        </div>
      </header>

      {/* Khu vực giữa: viên thuốc hồng + khung 4 góc trắng + hướng dẫn fallback */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-5 px-5 py-4">
        <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-center text-sm font-semibold text-white shadow-raised">
          <SparkleIcon aria-hidden className="size-4 shrink-0" weight="fill" />
          <span>Quét QR để kiểm tra trước khi trả tiền</span>
        </div>

        {/* Khung ngắm 4 góc trắng */}
        <div
          aria-hidden
          className="relative size-[232px] overflow-hidden rounded-[22px] bg-white/[0.04]"
        >
          <span className="absolute top-0 left-0 size-10 rounded-tl-[20px] border-t-[3.5px] border-l-[3.5px] border-white" />
          <span className="absolute top-0 right-0 size-10 rounded-tr-[20px] border-t-[3.5px] border-r-[3.5px] border-white" />
          <span className="absolute bottom-0 left-0 size-10 rounded-bl-[20px] border-b-[3.5px] border-l-[3.5px] border-white" />
          <span className="absolute right-0 bottom-0 size-10 rounded-br-[20px] border-r-[3.5px] border-b-[3.5px] border-white" />

          {camState === 'ready' && (
            <span className="animate-scan-beam absolute inset-x-4 top-0 h-[2.5px] rounded-full bg-[linear-gradient(90deg,transparent,var(--color-brand-300),var(--color-brand),var(--color-brand-300),transparent)]" />
          )}

          {camState !== 'ready' && (
            <div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-white/85">
              <CameraSlashIcon className="size-9 text-white/75" weight="duotone" />
              <p className="text-sm font-medium">
                {camState === 'starting'
                  ? 'Đang bật camera...'
                  : 'Camera chưa sẵn sàng'}
              </p>
            </div>
          )}
        </div>

        {fallbackText && (
          <div className="flex w-full max-w-[320px] flex-col items-center gap-2.5 rounded-[18px] bg-white/12 px-4 py-3 text-center ring-1 ring-white/20 backdrop-blur-md">
            <p className="text-sm leading-relaxed text-white/95">{fallbackText}</p>
            {camState !== 'insecure' && (
              <button
                type="button"
                onClick={retryScan}
                className="min-h-11 rounded-full bg-white/18 px-4 text-sm font-semibold text-white transition-[background-color,scale] duration-150 hover:bg-white/28 active:scale-[0.96]"
              >
                Thử bật lại camera
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="flex w-full max-w-[320px] items-start gap-2 rounded-[16px] bg-danger px-3.5 py-2.5 text-sm font-medium text-white shadow-raised"
          >
            <WarningCircleIcon aria-hidden className="mt-0.5 size-5 shrink-0" weight="fill" />
            <span>{errorMsg}</span>
          </p>
        )}

        {plainTextQr !== null && (
          <div className="flex w-full max-w-[320px] flex-col gap-2.5 rounded-[18px] bg-surface p-4 text-ink shadow-raised">
            <p className="text-sm font-bold text-brand-900">Nội dung mã QR</p>
            <p className="rounded-lg bg-ground px-3 py-2 text-sm break-all text-ink">
              {plainTextQr}
            </p>
            <div className="flex gap-2">
              <Link
                to={`/lookup?q=${encodeURIComponent(plainTextQr)}`}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand px-3 text-sm font-semibold text-white transition-[background-color,scale] duration-150 hover:bg-brand-strong active:scale-[0.96]"
              >
                <MagnifyingGlassIcon aria-hidden className="size-4" weight="bold" />
                Tra cứu
              </Link>
              <button
                type="button"
                onClick={retryScan}
                className="min-h-11 rounded-full bg-ground px-4 text-sm font-semibold text-ink transition-[background-color,scale] duration-150 hover:bg-hairline active:scale-[0.96]"
              >
                Quét lại
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Cụm dưới đáy: nút tròn trắng Chọn ảnh QR */}
      <footer className="relative z-10 flex flex-col items-center gap-2 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          aria-label="Chọn ảnh chứa mã QR"
          className="sr-only"
          onChange={(e) => void handlePickImage(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={fileBusy}
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center gap-2 rounded-2xl px-4 py-1 text-white transition-[opacity,scale] duration-150 active:scale-[0.96] disabled:opacity-60"
        >
          <span className="grid size-16 place-items-center rounded-full bg-white text-brand shadow-raised">
            <ImagesIcon aria-hidden className="size-8" weight="duotone" />
          </span>
          <span className="text-sm font-semibold text-white">
            {fileBusy ? 'Đang đọc ảnh...' : 'Chọn ảnh QR'}
          </span>
        </button>
      </footer>
    </div>
  )
}
