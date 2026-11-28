import { SkeletonList } from '../components/ui/Skeleton'

/**
  Khung tạm khi mở thẳng một trang con (ví dụ link chia sẻ) và mã của trang đó còn đang tải.
  Giữ thanh trên cùng màu thương hiệu để người dùng không thấy màn hình trắng.
*/
export function AppShellFallback() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-app flex-col bg-ground">
      <div aria-hidden className="h-topbar bg-brand-strong" />
      <div className="px-4 pt-4">
        <SkeletonList count={3} label="Đang mở trang" />
      </div>
    </div>
  )
}
