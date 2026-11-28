const vnd = new Intl.NumberFormat('vi-VN')

/** 2450000 thành "2.450.000 đ" */
export function formatVnd(amount: number): string {
  return `${vnd.format(amount)} đ`
}

const timeAndDateParts = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
})

function dateParts(iso: string): Record<string, string> {
  return Object.fromEntries(
    timeAndDateParts.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  )
}

/**
  "14:05 24/11". Ghép từng phần vì Intl của vài trình duyệt nối ngày tháng bằng dấu gạch
  ("05-12") thay vì dấu "/".
*/
export function formatDateTime(iso: string): string {
  const p = dateParts(iso)
  return `${p.hour}:${p.minute} ${p.day}/${p.month}`
}

/** "14:02 ngày 25/11" */
export function formatTimeAndDate(iso: string): string {
  const p = dateParts(iso)
  return `${p.hour}:${p.minute} ngày ${p.day}/${p.month}`
}

/** "17:15 - 28/11" cho từng dòng lịch sử giao dịch */
export function formatTransferTime(iso: string): string {
  const p = dateParts(iso)
  return `${p.hour}:${p.minute} - ${p.day}/${p.month}`
}

const vnYearMonthFmt = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
})

/** Trích năm, tháng và khóa "YYYY-MM" theo giờ Việt Nam (+07:00). */
export function vnYearMonth(input: string | Date): { year: number; month: number; key: string } {
  const date = typeof input === 'string' ? new Date(input) : input
  const parts = Object.fromEntries(
    vnYearMonthFmt.formatToParts(date).map((p) => [p.type, p.value]),
  )
  const year = Number(parts.year)
  const month = Number(parts.month)
  return { year, month, key: `${parts.year}-${parts.month}` }
}

/** "Tháng 11/2026" cho dải tiêu đề nhóm giao dịch */
export function formatMonthHeading(year: number, month: number): string {
  return `Tháng ${month}/${year}`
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
