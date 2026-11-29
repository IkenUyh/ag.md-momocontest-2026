import type { Icon as PhIcon } from '@phosphor-icons/react'
import { useMatches } from 'react-router-dom'

/**
  Biến thể màu của dải đầu trang, khai trong index.css (.page-hero[data-hero]).
  'plain' là trang không có dải đầu trang (trang dev).
*/
export type RouteTone =
  'home' | 'cases' | 'transactions' | 'me' | 'hub' | 'help' | 'lookup' | 'plain'

/** Thông tin gắn vào route để layout dựng thanh trên, nền đầu trang và màn chờ. */
export type RouteHandle = {
  /** Tiêu đề trang con. Không có thì thanh trên hiện tên ví (trang chủ). */
  title?: string
  /** Ẩn nút quay lại, ví dụ trang người thân mở từ link */
  noBack?: boolean
  /** Ẩn cụm nút hỗ trợ và về trang chủ, cho trang người ngoài ví mở (người thân) */
  bare?: boolean
  /** Biến thể màu của dải đầu trang. Mọi route trừ 'plain' có dải đậm nên thanh trên chữ trắng khi ở đỉnh */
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
