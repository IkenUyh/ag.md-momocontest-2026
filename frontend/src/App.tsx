import type { ComponentType } from 'react'
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom'
import { DemoTourProvider } from './components/tour/DemoTourContext'
import { AppLayout } from './layouts/AppLayout'
import { AppShellFallback } from './layouts/AppShellFallback'
import type { RouteHandle } from './layouts/routeHandle'
import HomePage from './pages/HomePage'

// Tiêu đề trên thanh trên lấy từ handle của route
const h = (handle: RouteHandle) => handle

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
          { index: true, element: <HomePage /> },
          {
            path: 'cases',
            lazy: page(() => import('./pages/CasesPage')),
            handle: h({ title: 'Hồ sơ nghi vấn' }),
          },
          {
            path: 'cases/:id',
            lazy: page(() => import('./pages/CaseDetailPage')),
            handle: h({ title: 'Chi tiết hồ sơ' }),
          },
          {
            path: 'transfer',
            lazy: page(() => import('./pages/TransferPage')),
            handle: h({ title: 'Chuyển tiền' }),
          },
          {
            path: 'help',
            lazy: page(() => import('./pages/HelpPage')),
            handle: h({ title: 'Tôi vừa bị lừa' }),
          },
          {
            path: 'about',
            lazy: page(() => import('./pages/AboutPage')),
            handle: h({ title: 'Thông tin ứng dụng' }),
          },
          // Trang thử API và component chỉ có khi chạy dev, bản build thật không chứa chúng
          ...(import.meta.env.DEV
            ? [
                {
                  path: 'dev/api',
                  lazy: page(() => import('./pages/DevApiPage')),
                  handle: h({ title: 'Thử API' }),
                },
                {
                  path: 'dev/ui',
                  lazy: page(() => import('./pages/DevUiPage')),
                  handle: h({ title: 'Component dùng chung' }),
                },
              ]
            : []),
          {
            path: '*',
            lazy: page(() => import('./pages/NotFoundPage')),
            handle: h({ title: 'Không tìm thấy trang' }),
          },
        ],
      },
      {
        // Người thân và đội vận hành: không có điều hướng của ví
        element: <AppLayout withNav={false} />,
        children: [
          {
            path: 'share/:token',
            lazy: page(() => import('./pages/SharePage')),
            handle: h({ title: 'Tóm tắt cho người thân', noBack: true }),
          },
          {
            path: 'ops',
            lazy: page(() => import('./pages/OpsPage')),
            handle: h({ title: 'Đội vận hành' }),
          },
          {
            path: 'tai-hien',
            lazy: page(() => import('./pages/ReplayListPage')),
            handle: h({ title: 'Tái hiện vụ thật' }),
          },
          {
            path: 'tai-hien/:id',
            lazy: page(() => import('./pages/ReplayPage')),
            handle: h({ title: 'Tái hiện vụ thật' }),
          },
        ],
      },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
