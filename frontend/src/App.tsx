import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import DevApiPage from './pages/DevApiPage'

const routes = [
  { path: '/', title: 'Trang chủ' },
  { path: '/cases', title: 'Hồ sơ nghi vấn' },
  { path: '/transfer', title: 'Chuyển tiền' },
  { path: '/help', title: 'Tôi vừa bị lừa' },
  { path: '/ops', title: 'Đội vận hành' },
]

function Placeholder({ title }: { title: string }) {
  return (
    <section className="space-y-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-gray-600">Khung frontend đã chạy. Màn hình này đang làm.</p>
    </section>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="mx-auto flex min-h-screen max-w-[480px] flex-col bg-white">
        <main className="flex-1 p-4">
          <Routes>
            {routes.map((r) => (
              <Route key={r.path} path={r.path} element={<Placeholder title={r.title} />} />
            ))}
            <Route path="/cases/:id" element={<Placeholder title="Chi tiết hồ sơ" />} />
            <Route path="/share/:token" element={<Placeholder title="Tóm tắt cho người thân" />} />
            <Route path="/dev/api" element={<DevApiPage />} />
            <Route path="*" element={<Placeholder title="Không tìm thấy trang" />} />
          </Routes>
        </main>
        <nav className="grid grid-cols-5 border-t text-center text-xs">
          {routes.map((r) => (
            <Link key={r.path} to={r.path} className="px-1 py-3">
              {r.title}
            </Link>
          ))}
        </nav>
      </div>
    </BrowserRouter>
  )
}
