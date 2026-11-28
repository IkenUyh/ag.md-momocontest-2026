import type { ComponentType } from 'react'
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom'
import { DemoTourProvider } from './components/tour/DemoTourContext'
import { AppLayout } from './layouts/AppLayout'
import { AppShellFallback } from './layouts/AppShellFallback'
import { ROUTE_META } from './layouts/routeMeta'
import HomePage from './pages/HomePage'

// Trang chủ tải ngay, các trang khác tải khi mở để lần đầu vào app nhanh hơn trên điện thoại
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
})

function DemoTourRoot() {
  return (
    <DemoTourProvider>
      <Outlet />
    </DemoTourProvider>
  )
}

const router = createBrowserRouter([
  {
    element: <DemoTourRoot />,
    HydrateFallback: AppShellFallback,
    children: [
      {
        // Người dùng ví: có thanh điều hướng dưới
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage />, handle: { tone: 'home' } },
          {
            path: 'cases',
            lazy: page(() => import('./pages/CasesPage')),
            handle: ROUTE_META['cases'],
          },
          {
            path: 'cases/:id',
            lazy: page(() => import('./pages/CaseDetailPage')),
            handle: ROUTE_META['cases/:id'],
          },
          {
            path: 'help',
            lazy: page(() => import('./pages/HelpPage')),
            handle: ROUTE_META['help'],
          },
          {
            path: 'transactions',
            lazy: page(() => import('./pages/TransactionsPage')),
            handle: ROUTE_META['transactions'],
          },
          {
            path: 'me',
            lazy: page(() => import('./pages/MePage')),
            handle: ROUTE_META['me'],
          },
          {
            path: 'an-tam',
            lazy: page(() => import('./pages/AnTamHubPage')),
            handle: ROUTE_META['an-tam'],
          },
          {
            path: 'an-tam/kich-ban/:id',
            lazy: page(() => import('./pages/ScenarioDetailPage')),
            handle: ROUTE_META['an-tam/kich-ban/:id'],
          },
          {
            path: 'lookup',
            lazy: page(() => import('./pages/LookupPage')),
            handle: ROUTE_META['lookup'],
          },
          {
            path: 'about',
            lazy: page(() => import('./pages/AboutPage')),
            handle: ROUTE_META['about'],
          },
          // Trang thử API và component chỉ có khi chạy dev, bản build thật không chứa chúng
          ...(import.meta.env.DEV
            ? [
                {
                  path: 'dev/api',
                  lazy: page(() => import('./pages/DevApiPage')),
                  handle: ROUTE_META['dev/api'],
                },
                {
                  path: 'dev/ui',
                  lazy: page(() => import('./pages/DevUiPage')),
                  handle: ROUTE_META['dev/ui'],
                },
              ]
            : []),
          {
            path: '*',
            lazy: page(() => import('./pages/NotFoundPage')),
            handle: ROUTE_META['*'],
          },
        ],
      },
      {
        // Người thân, đội vận hành và luồng chuyển tiền: không có thanh điều hướng dưới
        element: <AppLayout withNav={false} />,
        children: [
          {
            path: 'transfer',
            lazy: page(() => import('./pages/TransferPage')),
            handle: ROUTE_META['transfer'],
          },
          {
            path: 'share/:token',
            lazy: page(() => import('./pages/SharePage')),
            handle: ROUTE_META['share/:token'],
          },
          {
            path: 'ops',
            lazy: page(() => import('./pages/OpsPage')),
            handle: ROUTE_META['ops'],
          },
          {
            path: 'tai-hien',
            lazy: page(() => import('./pages/ReplayListPage')),
            handle: ROUTE_META['tai-hien'],
          },
          {
            path: 'tai-hien/:id',
            lazy: page(() => import('./pages/ReplayPage')),
            handle: ROUTE_META['tai-hien/:id'],
          },
        ],
      },
      {
        // Quét mã QR dùng nền tối toàn màn, không có thanh điều hướng dưới
        path: 'scan',
        lazy: page(() => import('./pages/ScanPage')),
        handle: ROUTE_META['scan'],
      },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
