import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from '../components/layout/BottomNav'
import { Footer } from '../components/layout/Footer'
import { TopBar } from '../components/layout/TopBar'
import { DemoTourBar } from '../components/tour/DemoTourBar'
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
          withNav
            ? 'flex flex-1 flex-col pb-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom))]'
            : 'flex flex-1 flex-col'
        }
      >
        {/* key theo đường dẫn để mỗi lần đổi trang nội dung trượt vào nhẹ */}
        <div key={pathname} className="animate-page-in flex-1">
          <Outlet />
        </div>
        <Footer />
        <DemoTourBar withNav={withNav} />
      </main>
      {withNav && <BottomNav />}
    </div>
  )
}
