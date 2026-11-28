import {
  ArrowsLeftRightIcon,
  ChartPieSliceIcon,
  FileMagnifyingGlassIcon,
  FilmStripIcon,
  FolderOpenIcon,
  InfoIcon,
  LifebuoyIcon,
  MagnifyingGlassIcon,
  QuestionIcon,
  ReceiptIcon,
  ScanIcon,
  ShieldCheckIcon,
  ShieldWarningIcon,
  UserCircleIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react'
import { matchPath } from 'react-router-dom'
import type { RouteHandle } from './routeHandle'

/*
  Trang gốc của một tab (Hồ sơ, Giao dịch, Tôi) không có nút quay lại, như app ví.
  Thông tin hiển thị của từng route, tách khỏi App.tsx để màn chờ biết trang sắp mở
  là trang nào (tên, biểu tượng, mô tả) trước khi mã của trang đó tải xong.
*/
export const ROUTE_META = {
  cases: {
    title: 'Hồ sơ nghi vấn',
    noBack: true,
    tone: 'cases',
    icon: FileMagnifyingGlassIcon,
    tagline: 'AI đọc ảnh chat, chỉ ra chiêu lừa đang ở bước nào',
  },
  'cases/:id': {
    title: 'Chi tiết hồ sơ',
    tone: 'cases',
    icon: FolderOpenIcon,
    tagline: 'Dòng thời gian và dự đoán bước tiếp theo',
  },
  transfer: {
    title: 'Chuyển tiền',
    tone: 'transactions',
    icon: ArrowsLeftRightIcon,
    tagline: 'Trợ lý hỏi chuyện trước khi tiền rời ví',
  },
  help: {
    title: 'Tôi vừa bị lừa',
    tone: 'me',
    icon: LifebuoyIcon,
    tagline: 'Giờ vàng: làm ngay để giữ lại tiền',
  },
  about: {
    title: 'Thông tin ứng dụng',
    tone: 'plain',
    icon: InfoIcon,
    tagline: 'Phiên bản, nguồn dữ liệu và cách hoạt động',
  },
  scan: {
    title: 'Quét mã QR',
    tone: 'plain',
    icon: ScanIcon,
    tagline: 'Kiểm tra mã QR trước khi trả tiền',
  },
  transactions: {
    title: 'Giao dịch',
    noBack: true,
    tone: 'transactions',
    icon: ReceiptIcon,
    tagline: 'Các giao dịch đã qua trợ lý kiểm tra',
  },
  me: {
    title: 'Tôi',
    noBack: true,
    tone: 'me',
    icon: UserCircleIcon,
    tagline: 'Tài khoản demo và thông tin ứng dụng',
  },
  'an-tam': {
    title: 'Chống lừa đảo',
    tone: 'hub',
    icon: ShieldCheckIcon,
    tagline: 'Thấy trước chiêu lừa, an tâm chuyển tiền',
  },
  'an-tam/kich-ban/:id': {
    title: 'Chi tiết kịch bản',
    tone: 'hub',
    icon: ShieldWarningIcon,
    tagline: 'Các bước nhận biết, dấu hiệu và lời khuyên',
  },
  lookup: {
    title: 'Tra cứu',
    tone: 'plain',
    darkTop: true,
    icon: MagnifyingGlassIcon,
    tagline: 'Kiểm tra SĐT, STK và đường link đáng ngờ',
  },
  'dev/api': { title: 'Thử API', tone: 'plain' },
  'dev/ui': { title: 'Component dùng chung', tone: 'plain' },
  'share/:token': {
    title: 'Tóm tắt cho người thân',
    noBack: true,
    bare: true,
    tone: 'me',
    icon: UsersThreeIcon,
    tagline: 'Người thân nhờ bạn xem giúp chuyện đáng ngờ',
  },
  ops: {
    title: 'Đội vận hành',
    tone: 'plain',
    icon: ChartPieSliceIcon,
    tagline: 'Hồ sơ nghi vấn và cụm đường dây',
  },
  'tai-hien': {
    title: 'Tái hiện vụ thật',
    tone: 'hub',
    icon: FilmStripIcon,
    tagline: 'Xem lại vụ thật theo từng lượt tin nhắn',
  },
  'tai-hien/:id': {
    title: 'Tái hiện vụ thật',
    tone: 'hub',
    icon: FilmStripIcon,
    tagline: 'Xem lại vụ thật theo từng lượt tin nhắn',
  },
  '*': { title: 'Không tìm thấy trang', tone: 'plain', icon: QuestionIcon },
} satisfies Record<string, RouteHandle>

export type RoutePath = keyof typeof ROUTE_META

/** Thông tin của route khớp đường dẫn, dùng cho màn chờ. Trang chủ không có thông tin riêng. */
export function metaForPath(pathname: string): RouteHandle | null {
  if (pathname === '/' || pathname === '') return null
  for (const [pattern, meta] of Object.entries(ROUTE_META)) {
    if (pattern === '*') continue
    if (matchPath({ path: `/${pattern}`, end: true }, pathname)) return meta
  }
  return ROUTE_META['*']
}
