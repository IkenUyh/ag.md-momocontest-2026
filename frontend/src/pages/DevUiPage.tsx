// Trang xem nhanh component dùng chung. Xóa trước khi nộp bài.
import { useState } from 'react'
import { FileMagnifyingGlassIcon } from '@phosphor-icons/react'
import { useSearchParams } from 'react-router-dom'
import { Button, ButtonLink } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { DemoBadge, DemoBanner } from '../components/ui/DemoMark'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorState } from '../components/ui/ErrorState'
import { RiskBadge } from '../components/ui/RiskBadge'
import { SkeletonList } from '../components/ui/Skeleton'
import { SplashContent } from '../layouts/RouteSplash'

export default function DevUiPage() {
  const [params] = useSearchParams()
  const [loading, setLoading] = useState(false)
  const retry = () => {
    setLoading(true)
    setTimeout(() => setLoading(false), 1500)
  }

  if (params.get('splash') === '1') {
    return (
      <div className="fixed inset-0 z-50 mx-auto flex max-w-app flex-col bg-ground">
        <SplashContent meta={null} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 pb-6">
      <p className="pt-4 text-ink-muted">Trang thử, không hiện cho người dùng.</p>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Nút</h2>
        <Button block>Tiếp tục</Button>
        <Button variant="secondary" block>
          Để sau
        </Button>
        <Button variant="danger" block>
          Hủy giao dịch
        </Button>
        <Button variant="ghost">Bỏ qua</Button>
        <Button loading block>
          Đang gửi
        </Button>
        <ButtonLink to="/" size="lg" block>
          Về trang chủ
        </ButtonLink>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Nhãn mức rủi ro</h2>
        <div className="flex flex-wrap gap-2">
          <RiskBadge level="safe" />
          <RiskBadge level="check" />
          <RiskBadge level="danger" />
        </div>
        <RiskBadge level="danger" size="lg" label="Nguy hiểm: giả danh công an" />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Nhãn mẫu mô phỏng</h2>
        <div>
          <DemoBadge />
        </div>
        <DemoBanner />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Thẻ</h2>
        <Card>
          <p className="font-semibold">Người lạ hỏi vay tiền</p>
          <p className="text-ink-muted">Zalo · 3 bằng chứng</p>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Đang tải</h2>
        <SkeletonList count={2} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Lỗi</h2>
        <ErrorState onRetry={retry} retrying={loading} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Trống</h2>
        <EmptyState
          icon={FileMagnifyingGlassIcon}
          title="Chưa có hồ sơ nào"
          description="Mở hồ sơ khi bạn đang nói chuyện với một người lạ."
          action={<Button>Mở hồ sơ mới</Button>}
        />
      </section>
    </div>
  )
}
