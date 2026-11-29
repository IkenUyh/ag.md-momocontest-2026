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
    title: 'Hồ sơ',
    noBack: true,
    tone: 'cases',
    icon: FileMagnifyingGlassIcon,
    tagline: 'Đọc ảnh chat, chỉ ra chiêu lừa',
  },
  'cases/:id': {
    title: 'Chi tiết hồ sơ',
    tone: 'cases',
    icon: FolderOpenIcon,
    tagline: 'Diễn biến và bước kẻ gian sắp làm',
  },
  transfer: {
    title: 'Chuyển tiền',
    tone: 'transactions',
    icon: ArrowsLeftRightIcon,
    tagline: 'Hỏi vài câu trước khi tiền rời ví',
  },
  help: {
    title: 'Tôi vừa bị lừa',
    tone: 'help',
    icon: LifebuoyIcon,
    tagline: 'Giờ vàng: làm ngay để giữ tiền',
  },
  about: {
    title: 'Giới thiệu',
    tone: 'me',
    icon: InfoIcon,
    tagline: 'Phiên bản và cách hoạt động',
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
    tagline: 'Các lần chuyển tiền đã kiểm tra',
  },
  me: {
    title: 'Tôi',
    noBack: true,
    tone: 'me',
    icon: UserCircleIcon,
    tagline: 'Tài khoản và lối tắt',
  },
  'an-tam': {
    title: 'Chống lừa đảo',
    tone: 'hub',
    icon: ShieldCheckIcon,
    tagline: 'Thấy trước chiêu lừa, an tâm hơn',
  },
  'an-tam/kich-ban/:id': {
    title: 'Chi tiết kịch bản',
    tone: 'hub',
    icon: ShieldWarningIcon,
    tagline: 'Các bước, dấu hiệu và lời khuyên',
  },
  lookup: {
    title: 'Tra cứu',
    tone: 'lookup',
    icon: MagnifyingGlassIcon,
    tagline: 'Kiểm tra SĐT, số tài khoản, link',
  },
  'dev/api': { title: 'Thử API', tone: 'plain' },
  'dev/ui': { title: 'Component dùng chung', tone: 'plain' },
  'share/:token': {
    title: 'Nhờ người thân xem',
    noBack: true,
    bare: true,
    tone: 'me',
    icon: UsersThreeIcon,
    tagline: 'Người thân nhờ bạn xem giúp',
  },
  ops: {
    title: 'Đội vận hành',
    tone: 'cases',
    icon: ChartPieSliceIcon,
    tagline: 'Hồ sơ nghi vấn và cụm đường dây',
  },
  'tai-hien': {
    title: 'Vụ thật',
    tone: 'hub',
    icon: FilmStripIcon,
    tagline: 'Xem lại từng tin nhắn của vụ thật',
  },
  'tai-hien/:id': {
    title: 'Vụ thật',
    tone: 'hub',
    icon: FilmStripIcon,
    tagline: 'Xem lại từng tin nhắn của vụ thật',
  },
  '*': { title: 'Không tìm thấy trang', tone: 'home', icon: QuestionIcon },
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
