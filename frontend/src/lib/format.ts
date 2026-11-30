const vnd = new Intl.NumberFormat('vi-VN')

/** 2450000 thành "2.450.000 đ" */
export function formatVnd(amount: number): string {
  return `${vnd.format(amount)} đ`
}

const vndShort = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/** Số tiền dễ đọc: 9000000000 thành "9 tỷ đồng", 1300000000 thành "1,3 tỷ đồng", 125000000 thành "125 triệu đồng" */
export function formatVndShort(amount: number): string {
  if (amount >= 1e9) return `${vndShort.format(amount / 1e9)} tỷ đồng`
  if (amount >= 1e6) return `${vndShort.format(amount / 1e6)} triệu đồng`
  return formatVnd(amount)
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

const dayMonthYearParts = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
})

/** "30/11/2026" theo giờ Việt Nam, kể cả khi chuỗi ISO ghi giờ UTC */
export function formatDayMonthYear(iso: string): string {
  const p = Object.fromEntries(
    dayMonthYearParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  )
  return `${p.day}/${p.month}/${p.year}`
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
  const parts = Object.fromEntries(vnYearMonthFmt.formatToParts(date).map((p) => [p.type, p.value]))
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

const VI_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
const VI_UNITS = ['', 'nghìn', 'triệu', 'tỷ']

function readThreeDigits(n: number, readZeroHundreds: boolean): string {
  const hundreds = Math.floor(n / 100)
  const tens = Math.floor((n % 100) / 10)
  const ones = n % 10
  const parts: string[] = []

  if (hundreds > 0 || readZeroHundreds) {
    parts.push(`${VI_DIGITS[hundreds]} trăm`)
  }

  if (tens > 1) {
    parts.push(`${VI_DIGITS[tens]} mươi`)
    if (ones === 1) parts.push('mốt')
    else if (ones === 4) parts.push('tư')
    else if (ones === 5) parts.push('lăm')
    else if (ones > 0) parts.push(VI_DIGITS[ones])
  } else if (tens === 1) {
    parts.push('mười')
    if (ones === 5) parts.push('lăm')
    else if (ones > 0) parts.push(VI_DIGITS[ones])
  } else if (ones > 0) {
    if (hundreds > 0 || readZeroHundreds) {
      parts.push('linh')
    }
    parts.push(VI_DIGITS[ones])
  }

  return parts.join(' ')
}

/** Đọc số tiền nguyên không âm thành chữ tiếng Việt (ví dụ 45000000 -> "Bốn mươi lăm triệu đồng"). */
export function numberToVietnameseWords(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Không đồng'
  const whole = Math.floor(amount)
  if (whole === 0) return 'Không đồng'

  const groups: number[] = []
  let rest = whole
  while (rest > 0) {
    groups.push(rest % 1000)
    rest = Math.floor(rest / 1000)
  }

  const parts: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]
    const unitIndex = i % 3
    const isBillionBoundary = i > 0 && i % 3 === 0

    if (g > 0) {
      const readZeroHundreds = i < groups.length - 1
      const groupWords = readThreeDigits(g, readZeroHundreds)
      const unit = isBillionBoundary ? 'tỷ' : VI_UNITS[unitIndex]
      parts.push(unit ? `${groupWords} ${unit}` : groupWords)
    } else if (isBillionBoundary) {
      // Nếu cả khối tỷ đều bằng 0 nhưng phía trên vẫn còn số thì vẫn giữ chữ "tỷ"
      parts.push('tỷ')
    }
  }

  const joined = parts.join(' ').trim()
  if (!joined) return 'Không đồng'
  return `${joined[0].toUpperCase()}${joined.slice(1)} đồng`
}

const latencyFmt = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** Định dạng độ trễ tính bằng giây, ví dụ 1.85 -> "1,9s", null -> "—". */
export function formatLatencySeconds(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—'
  if (seconds <= 0) return `${latencyFmt.format(0)}s`
  if (seconds < 0.1) return `< ${latencyFmt.format(0.1)}s`
  return `${latencyFmt.format(seconds)}s`
}

const percentFmt = new Intl.NumberFormat('vi-VN', {
  style: 'percent',
  maximumFractionDigits: 1,
})

/** Định dạng tỷ lệ 0..1 thành phần trăm tiếng Việt, ví dụ 0.125 -> "12,5%". */
export function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return percentFmt.format(0)
  return percentFmt.format(Math.max(0, rate))
}
