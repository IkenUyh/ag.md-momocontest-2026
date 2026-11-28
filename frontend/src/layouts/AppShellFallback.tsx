import { metaForPath } from './routeMeta'
import { SplashContent } from './RouteSplash'

/**
  Màn chờ khi mở thẳng một trang con (ví dụ link chia sẻ) mà mã của trang đó còn đang tải.
  Hiện tên và biểu tượng của đúng trang sắp mở, để người dùng không thấy màn hình trắng.
*/
export function AppShellFallback() {
  const pathname = typeof window === 'undefined' ? '/' : window.location.pathname
  return (
    <div className="mx-auto flex min-h-dvh max-w-app flex-col bg-ground">
      <SplashContent meta={metaForPath(pathname)} />
    </div>
  )
}
