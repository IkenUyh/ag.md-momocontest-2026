const vnd = new Intl.NumberFormat('vi-VN')

/** 2450000 thành "2.450.000 đ" */
export function formatVnd(amount: number): string {
  return `${vnd.format(amount)} đ`
}

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
})

/** "14:05 24/11" */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}

const timeAndDateParts = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
})

/** "14:02 ngày 25/11" */
export function formatTimeAndDate(iso: string): string {
  const parts = Object.fromEntries(
    timeAndDateParts.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  )
  return `${parts.hour}:${parts.minute} ngày ${parts.day}/${parts.month}`
}

/** "5 phút trước", "Hôm qua"... cho danh sách. */
export function formatRelative(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime())
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'Vừa xong'
  if (min < 60) return `${min} phút trước`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.round(hours / 24)
  if (days === 1) return 'Hôm qua'
  if (days < 7) return `${days} ngày trước`
  return formatDateTime(iso)
}
