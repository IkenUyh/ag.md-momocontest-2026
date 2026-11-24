import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import type { RouteHandle } from './layouts/routeHandle'
import CaseDetailPage from './pages/CaseDetailPage'
import CasesPage from './pages/CasesPage'
import DevApiPage from './pages/DevApiPage'
import DevUiPage from './pages/DevUiPage'
import HelpPage from './pages/HelpPage'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import OpsPage from './pages/OpsPage'
import SharePage from './pages/SharePage'
import TransferPage from './pages/TransferPage'

// Tiêu đề trên thanh trên lấy từ handle của route
const h = (handle: RouteHandle) => handle

const router = createBrowserRouter([
  {
    // Người dùng ví: có thanh điều hướng dưới
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'cases', element: <CasesPage />, handle: h({ title: 'Hồ sơ nghi vấn' }) },
      { path: 'cases/:id', element: <CaseDetailPage />, handle: h({ title: 'Chi tiết hồ sơ' }) },
      { path: 'transfer', element: <TransferPage />, handle: h({ title: 'Chuyển tiền' }) },
      { path: 'help', element: <HelpPage />, handle: h({ title: 'Tôi vừa bị lừa' }) },
      { path: 'dev/api', element: <DevApiPage />, handle: h({ title: 'Thử API' }) },
      { path: 'dev/ui', element: <DevUiPage />, handle: h({ title: 'Component dùng chung' }) },
      { path: '*', element: <NotFoundPage />, handle: h({ title: 'Không tìm thấy trang' }) },
    ],
  },
  {
    // Người thân và đội vận hành: không có điều hướng của ví
    element: <AppLayout withNav={false} />,
    children: [
      {
        path: 'share/:token',
        element: <SharePage />,
        handle: h({ title: 'Tóm tắt cho người thân', noBack: true }),
      },
      { path: 'ops', element: <OpsPage />, handle: h({ title: 'Đội vận hành' }) },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
