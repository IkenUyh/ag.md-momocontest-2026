import type { Icon as PhIcon } from '@phosphor-icons/react'
import { useMatches } from 'react-router-dom'

/** Màu nền đầu trang theo tab, khai trong index.css (.app-tone[data-tone]) */
export type RouteTone = 'home' | 'cases' | 'transactions' | 'me' | 'hub' | 'plain'

/** Thông tin gắn vào route để layout dựng thanh trên, nền đầu trang và màn chờ. */
export type RouteHandle = {
  /** Tiêu đề trang con. Không có thì thanh trên hiện tên ví (trang chủ). */
  title?: string
  /** Ẩn nút quay lại, ví dụ trang người thân mở từ link */
  noBack?: boolean
  /** Ẩn cụm nút hỗ trợ và về trang chủ, cho trang người ngoài ví mở (người thân) */
  bare?: boolean
  /** Đầu trang dùng nền đậm (chữ và nút trên thanh trên chuyển sang trắng khi chưa cuộn) */
  darkTop?: boolean
  /** Nền gradient đầu trang */
  tone?: RouteTone
  /** Biểu tượng lớn trên màn chờ khi trang đang tải */
  icon?: PhIcon
  /** Một dòng mô tả dưới tên trang trên màn chờ */
  tagline?: string
}

export function useRouteHandle(): RouteHandle {
  const matches = useMatches()
  const last = matches[matches.length - 1]
  return (last?.handle as RouteHandle | undefined) ?? {}
}
