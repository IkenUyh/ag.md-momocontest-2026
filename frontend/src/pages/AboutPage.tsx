import { useState } from 'react'
import { Link } from 'react-router-dom'
import { USE_MOCK } from '../api/client'
import { Logo } from '../components/layout/Logo'
import { HERO_OVERLAP, HeroChip, HeroText, PageHero } from '../components/layout/PageHero'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { APP_NAME, APP_TAGLINE, DISCLAIMER } from '../config'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

const CHECKPOINTS = [
  {
    title: 'Đọc chat, mở hồ sơ nghi vấn',
    body: 'Gửi ảnh chụp cuộc chat. AI chỉ ra kịch bản, bước hiện tại và đoán trước bước kẻ gian sẽ làm tiếp.',
    to: '/cases?new=1',
  },
  {
    title: 'Hỏi lại lúc chuyển tiền',
    body: 'Trước khi tiền rời ví, hỏi tối đa 3 câu theo đúng kịch bản. Có thể chuyển chậm 15 phút để kịp hủy.',
    to: '/transfer',
  },
  {
    title: 'Giờ vàng sau khi bị lừa',
    body: 'Lỡ chuyển rồi thì có sẵn việc cần làm ngay, đơn tố giác soạn từ hồ sơ và link gửi người thân.',
    to: '/help',
  },
] as const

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
    <div className="flex flex-col pb-4">
      <PageHero labelledBy="about-hero-title">
        <div className="flex w-full items-center gap-3">
          <Logo className="size-12 shrink-0 rounded-[14px] ring-1 ring-white/30" />
          <div className="flex min-w-0 flex-col items-start gap-1">
            <h2
              id="about-hero-title"
              className="text-xl font-bold tracking-[-0.01em] whitespace-nowrap text-white"
            >
              {APP_NAME}
            </h2>
            <HeroChip />
          </div>
        </div>
        <HeroText>{APP_TAGLINE}</HeroText>
      </PageHero>

      <div className={`${HERO_OVERLAP} flex flex-col gap-4 px-4`}>
        <Card
          as="section"
          aria-labelledby="about-what"
          className="space-y-3 rounded-[24px] shadow-raised"
        >
          <h2 id="about-what" className="text-lg font-bold text-brand-900">
            {APP_NAME} làm gì
          </h2>
          <p className="text-md leading-relaxed text-ink">
            Đọc đoạn chat để nhận ra bạn đang ở bước mấy của một kịch bản lừa đảo, rồi theo bạn tới
            lúc chuyển tiền và cả sau khi lỡ bị lừa.
          </p>
          <ol className="space-y-2">
            {CHECKPOINTS.map((cp, i) => (
              <li key={cp.to}>
                <Link
                  to={cp.to}
                  className="flex gap-3 rounded-[14px] bg-brand-50 p-3 transition-[background-color] duration-150 hover:bg-brand-100/70"
                >
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-md font-semibold text-brand-900">{cp.title}</span>
                    <span className="block text-sm leading-snug text-ink-muted">{cp.body}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="text-sm text-ink-muted">
            {APP_NAME} do đội ag.md (3 thành viên) làm. Dữ liệu trong ứng dụng là mẫu mô phỏng,
            không có tiền thật.
          </p>
          <p className="text-sm leading-relaxed text-ink-muted">{DISCLAIMER}</p>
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
      </div>
    </div>
  )
}
