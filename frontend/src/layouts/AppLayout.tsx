import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from '../components/layout/BottomNav'
import { Footer } from '../components/layout/Footer'
import { TopBar } from '../components/layout/TopBar'
import { DemoTourBar } from '../components/tour/DemoTourBar'
import { useRouteHandle } from './routeHandle'
import { RouteSplash } from './RouteSplash'

/**
  Khung chung: thanh trên, nội dung, chân trang, thanh điều hướng dưới. Rộng tối đa 480px.
  Mỗi trang tự vẽ dải đầu trang gradient (PageHero) theo handle.tone. Thanh trên nằm trong suốt
  trên dải đó với chữ trắng, cuộn xuống thì thành nền trắng chữ đậm.
*/
export function AppLayout({ withNav = true }: { withNav?: boolean }) {
  const { pathname } = useLocation()
  const { title, noBack, bare, tone } = useRouteHandle()
  const [prevPath, setPrevPath] = useState(pathname)
  const [hasNavigated, setHasNavigated] = useState(false)

  if (pathname !== prevPath) {
    setPrevPath(pathname)
    if (!hasNavigated) setHasNavigated(true)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-app flex-col bg-ground">
      <TopBar
        title={title}
        showBack={!!title && !noBack}
        bare={bare}
        onDarkTop={(tone ?? 'home') !== 'plain'}
      />
      <main
        className={
          withNav
            ? 'flex flex-1 flex-col pb-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+1.5rem)]'
            : 'flex flex-1 flex-col'
        }
      >
        {/* Bỏ qua hiệu ứng ở lần tải đầu; các lần chuyển trang dùng recipe Page side-by-side */}
        <div key={pathname} className={hasNavigated ? 't-page-enter flex-1' : 'flex-1'}>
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
