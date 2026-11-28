export interface VietQrData {
  bin: string
  account: string
  amount?: number
  note?: string
  recipientName?: string
}

export type QrPayload =
  | { kind: 'vietqr'; data: VietQrData }
  | { kind: 'link'; url: string }
  | { kind: 'text'; text: string }

/** Đọc chuỗi chuẩn EMVCo Tag-Length-Value (TTLLVALUE). Trả null nếu sai cấu trúc. */
function parseTlv(raw: string): Map<string, string> | null {
  if (!raw || raw.length < 4) return null
  const result = new Map<string, string>()
  let offset = 0
  while (offset < raw.length) {
    if (offset + 4 > raw.length) return null
    const tag = raw.slice(offset, offset + 2)
    const lenStr = raw.slice(offset + 2, offset + 4)
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) return null
    const len = Number(lenStr)
    const valueStart = offset + 4
    const valueEnd = valueStart + len
    if (valueEnd > raw.length) return null
    result.set(tag, raw.slice(valueStart, valueEnd))
    offset = valueEnd
  }
  return result
}

/**
 * Tách thông tin chuyển khoản từ chuỗi VietQR chuẩn EMVCo:
 * - Tag 00: phiên bản ('01')
 * - Tag 38: thông tin ngân hàng/ví thụ hưởng (sub-tag 01 chứa sub-tag 00 = BIN, sub-tag 01 = STK)
 * - Tag 54: số tiền
 * - Tag 59: tên người nhận (tùy chọn)
 * - Tag 62: dữ liệu bổ sung (sub-tag 08 hoặc 05 = nội dung chuyển khoản)
 */
export function parseVietQr(raw: string): VietQrData | null {
  const trimmed = raw.trim()
  const root = parseTlv(trimmed)
  if (!root) return null
  if (root.get('00') !== '01') return null

  const tag38 = root.get('38')
  if (!tag38) return null
  const merchant = parseTlv(tag38)
  if (!merchant) return null

  const aid = merchant.get('00')
  if (aid && aid.toUpperCase() !== 'A000000727') return null

  const rawBeneficiary = merchant.get('01')
  if (!rawBeneficiary) return null
  const beneficiary = parseTlv(rawBeneficiary)
  if (!beneficiary) return null

  const bin = beneficiary.get('00')?.trim() ?? ''
  const account = beneficiary.get('01')?.trim() ?? ''
  if (!/^\d{6}$/.test(bin) || !account) return null

  const data: VietQrData = { bin, account }

  const rawAmount = root.get('54')?.trim()
  if (rawAmount && /^\d+(?:\.\d+)?$/.test(rawAmount)) {
    const parsedAmount = Number(rawAmount)
    if (Number.isFinite(parsedAmount) && parsedAmount > 0) {
      data.amount = Math.round(parsedAmount)
    }
  }

  const rawName = root.get('59')?.trim()
  if (rawName) {
    data.recipientName = rawName
  }

  const rawTag62 = root.get('62')
  if (rawTag62) {
    const extra = parseTlv(rawTag62)
    const note = (extra?.get('08') ?? extra?.get('05'))?.trim()
    if (note) {
      data.note = note
    }
  }

  return data
}

const DOMAIN_LIKE_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)+(?:[/?#].*)?$/i

/** Phân loại nội dung mã QR thành VietQR, đường link hoặc văn bản thường. */
export function classifyQrPayload(raw: string): QrPayload {
  const trimmed = raw.trim()
  const vietqr = parseVietQr(trimmed)
  if (vietqr) {
    return { kind: 'vietqr', data: vietqr }
  }

  if (/^https?:\/\/\S+$/i.test(trimmed) || (!/\s/.test(trimmed) && DOMAIN_LIKE_RE.test(trimmed))) {
    return { kind: 'link', url: trimmed }
  }

  return { kind: 'text', text: trimmed }
}
