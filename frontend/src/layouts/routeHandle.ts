import { useMatches } from 'react-router-dom'

/** Thông tin gắn vào route để layout dựng thanh trên. */
export type RouteHandle = {
  /** Tiêu đề trang con. Không có thì thanh trên hiện tên ví (trang chủ). */
  title?: string
  /** Ẩn nút quay lại, ví dụ trang người thân mở từ link */
  noBack?: boolean
}

export function useRouteHandle(): RouteHandle {
  const matches = useMatches()
  const last = matches[matches.length - 1]
  return (last?.handle as RouteHandle | undefined) ?? {}
}
