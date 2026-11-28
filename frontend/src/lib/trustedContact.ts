/** Người thân tin cậy, lưu trên máy này để lần sau bấm gọi ngay. Không gửi lên máy chủ. */
export interface TrustedContact {
  name: string
  phone: string
}

const KEY = 'agmd-nguoi-than'

export function loadTrustedContact(): TrustedContact | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<TrustedContact>
    return typeof v.phone === 'string' && v.phone ? { name: v.name ?? '', phone: v.phone } : null
  } catch {
    return null
  }
}

export function saveTrustedContact(c: TrustedContact | null) {
  try {
    if (c) window.localStorage.setItem(KEY, JSON.stringify(c))
    else window.localStorage.removeItem(KEY)
  } catch {
    // Trình duyệt chặn lưu: vẫn gọi được trong lần này
  }
}

/** Giữ chữ số và dấu + để dùng trong tel: */
export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
