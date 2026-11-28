import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from '../components/layout/BottomNav'
import { Footer } from '../components/layout/Footer'
import { TopBar } from '../components/layout/TopBar'
import { DemoTourBar } from '../components/tour/DemoTourBar'
import { useRouteHandle } from './routeHandle'
import { RouteSplash } from './RouteSplash'

/**
  Khung chung: thanh trên, nội dung, chân trang, thanh điều hướng dưới. Rộng tối đa 480px.
  Nền đầu trang đổi màu theo tab (handle.tone), thanh trên nằm trong suốt bên trên nền đó.
*/
export function AppLayout({ withNav = true }: { withNav?: boolean }) {
  const { pathname } = useLocation()
  const { title, noBack, bare, darkTop, tone } = useRouteHandle()

  return (
    <div
      data-tone={tone ?? (withNav ? 'home' : 'plain')}
      className="app-tone mx-auto flex min-h-dvh max-w-app flex-col"
    >
      <TopBar title={title} showBack={!!title && !noBack} bare={bare} onDarkTop={darkTop} />
      <main
        className={
          withNav
            ? 'flex flex-1 flex-col pb-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+1.5rem)]'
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
      <RouteSplash withNav={withNav} />
    </div>
  )
}
