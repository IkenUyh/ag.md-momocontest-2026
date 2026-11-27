import { useState } from 'react'
import { USE_MOCK } from '../api/client'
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
    <section className="space-y-4 px-4 pt-4">
      <Card as="section" className="space-y-3">
        <h1 className="text-xl font-semibold text-ink">{APP_NAME}</h1>
        <p className="text-md leading-relaxed text-ink-muted">
          Hệ thống hỗ trợ nhận diện dấu hiệu lừa đảo và xử lý sự cố cho người dùng ví điện tử.
        </p>
        <p className="text-md leading-relaxed text-ink-muted">{DISCLAIMER}</p>
      </Card>

      <Card as="section" className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">Thông tin bản dựng</h2>
        <dl className="space-y-2 text-md">
          <div className="flex items-center justify-between gap-4 border-b border-hairline pb-2">
            <dt className="text-ink-muted">Mã commit</dt>
            <dd className="font-mono font-medium text-ink">{__BUILD_COMMIT__}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-hairline pb-2">
            <dt className="text-ink-muted">Chế độ dữ liệu</dt>
            <dd className="font-medium text-ink">
              {USE_MOCK ? 'Dữ liệu giả lập trên trình duyệt' : 'Máy chủ thật'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-ink-muted">Địa chỉ API</dt>
            <dd className="truncate font-mono text-sm text-ink">{API_BASE_URL || 'Chưa đặt'}</dd>
          </div>
        </dl>

        <button
          type="button"
          disabled={health.status === 'loading'}
          onClick={checkHealth}
          className="min-h-tap w-full rounded-lg bg-brand px-4 py-2 text-md font-medium text-on-brand disabled:opacity-50"
        >
          {health.status === 'loading'
            ? 'Đang kiểm tra…'
            : 'Kiểm tra kết nối máy chủ (/api/health)'}
        </button>

        {health.status === 'ok' && (
          <p className="rounded-lg bg-safe-soft p-3 text-md text-safe">
            Kết nối ổn định: {health.detail}
          </p>
        )}
        {health.status === 'error' && (
          <p className="rounded-lg bg-danger-soft p-3 text-md text-danger">{health.detail}</p>
        )}
      </Card>
    </section>
  )
}
