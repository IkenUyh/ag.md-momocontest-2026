export type TextPart = { kind: 'text'; text: string } | { kind: 'phone'; text: string; tel: string }

// Dãy từ 3 đến 15 chữ số, cho phép dấu cách hoặc dấu chấm giữa các nhóm: 113, 1900 0000, 0900.000.001, +84 900 000 001
const PHONE_RE = /(?<![\d+])\+?\d(?:[ .]?\d){2,14}(?!\d)/g

/** Tách chuỗi liên hệ thành phần chữ và phần số điện thoại, giữ nguyên chữ còn lại. */
export function splitPhones(text: string): TextPart[] {
  const parts: TextPart[] = []
  let last = 0
  for (const m of text.matchAll(PHONE_RE)) {
    const start = m.index
    if (start > last) parts.push({ kind: 'text', text: text.slice(last, start) })
    parts.push({ kind: 'phone', text: m[0], tel: m[0].replace(/[^\d+]/g, '') })
    last = start + m[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}
