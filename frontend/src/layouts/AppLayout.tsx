import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from '../components/layout/BottomNav'
import { Footer } from '../components/layout/Footer'
import { TopBar } from '../components/layout/TopBar'
import { useRouteHandle } from './routeHandle'

/** Khung chung: thanh trên, nội dung, chân trang, thanh điều hướng dưới. Rộng tối đa 480px. */
export function AppLayout({ withNav = true }: { withNav?: boolean }) {
  const { pathname } = useLocation()
  const { title, noBack } = useRouteHandle()

  return (
    <div className="mx-auto flex min-h-dvh max-w-app flex-col bg-ground">
      <TopBar title={title} showBack={!!title && !noBack} />
      <main
        className={
          withNav ? 'flex-1 pb-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom))]' : 'flex-1'
        }
      >
        {/* key theo đường dẫn để mỗi lần đổi trang nội dung trượt vào nhẹ */}
        <div key={pathname} className="animate-page-in">
          <Outlet />
        </div>
        <Footer />
      </main>
      {withNav && <BottomNav />}
    </div>
  )
}
