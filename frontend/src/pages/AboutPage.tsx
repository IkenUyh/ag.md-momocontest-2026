import { useState } from 'react'
import { SparkleIcon } from '@phosphor-icons/react'
import { USE_MOCK } from '../api/client'
import { Logo } from '../components/layout/Logo'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { APP_NAME, DISCLAIMER } from '../config'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

type HealthState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; detail: string }
  | { status: 'error'; detail: string }

export default function AboutPage() {
  const [health, setHealth] = useState<HealthState>({ status: 'idle' })

  async function checkHealth() {
    if (!API_BASE_URL) {
      setHealth({ status: 'error', detail: 'Chưa cấu hình địa chỉ máy chủ (VITE_API_BASE_URL).' })
      return
    }
    setHealth({ status: 'loading' })
    try {
      const res = await fetch(`${API_BASE_URL}/api/health`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      })
      const text = await res.text()
      if (!res.ok) {
        setHealth({ status: 'error', detail: `Máy chủ trả mã ${res.status}.` })
        return
      }
      setHealth({ status: 'ok', detail: text || 'Kết nối thành công (HTTP 200).' })
    } catch {
      setHealth({
        status: 'error',
        detail: 'Không gọi được /api/health. Kiểm tra máy chủ đang chạy và cấu hình CORS.',
      })
    }
  }

  return (
    <section className="space-y-4 px-4 pt-2 pb-4">
      <Card as="section" className="space-y-3">
        <div className="flex items-center gap-3">
          <Logo className="size-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-brand-900">{APP_NAME}</h2>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,var(--color-ai-soft),var(--color-ai-soft-2))] px-2.5 py-0.5 text-xs font-semibold text-ai">
              Bảo mật bởi AI
              <SparkleIcon aria-hidden className="size-3.5" weight="fill" />
            </span>
          </div>
        </div>
        <p className="text-md leading-relaxed text-ink-muted">
          Hệ thống hỗ trợ nhận diện dấu hiệu lừa đảo và xử lý sự cố cho người dùng ví điện tử.
        </p>
        <p className="text-md leading-relaxed text-ink-muted">{DISCLAIMER}</p>
      </Card>

      <Card as="section" className="space-y-3">
        <h2 className="text-lg font-bold text-brand-900">Thông tin bản dựng</h2>
        <dl className="space-y-2.5 text-md">
          <div className="flex items-center justify-between gap-4 border-b border-hairline pb-2">
            <dt className="shrink-0 text-ink-muted">Mã commit</dt>
            <dd className="text-right font-mono font-medium text-ink tabular-nums">
              {__BUILD_COMMIT__}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-hairline pb-2">
            <dt className="shrink-0 text-ink-muted">Chế độ dữ liệu</dt>
            <dd className="text-right font-medium text-ink">
              {USE_MOCK ? 'Dữ liệu giả lập trên trình duyệt' : 'Máy chủ thật'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="shrink-0 text-ink-muted">Địa chỉ API</dt>
            <dd className="min-w-0 truncate text-right font-mono text-sm text-ink">
              {API_BASE_URL || 'Chưa đặt'}
            </dd>
          </div>
        </dl>

        <Button
          variant="primary"
          size="lg"
          block
          loading={health.status === 'loading'}
          onClick={checkHealth}
        >
          {health.status === 'loading'
            ? 'Đang kiểm tra…'
            : 'Kiểm tra kết nối máy chủ (/api/health)'}
        </Button>

        {health.status === 'ok' && (
          <p className="rounded-[12px] bg-safe-soft p-3 text-md text-safe">
            Kết nối ổn định: {health.detail}
          </p>
        )}
        {health.status === 'error' && (
          <p className="rounded-[12px] bg-danger-soft p-3 text-md text-danger">{health.detail}</p>
        )}
      </Card>
    </section>
  )
}
