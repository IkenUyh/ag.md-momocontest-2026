import { useState } from 'react'

/** Cách cũ cho trình duyệt không cho dùng navigator.clipboard (WebView trong ứng dụng chat, iOS cũ). */
function legacyCopy(text: string): boolean {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.top = '0'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(ta)
  return ok
}

/**
 * Chép chữ vào bộ nhớ tạm. `copied` bật trong 2,5 giây để nút đổi chữ thành "Đã chép".
 * `failed` bật khi trình duyệt chặn, để màn hình nhắc người dùng tự nhấn giữ để chép.
 */
export function useCopy() {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)

  async function copy(text: string) {
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      ok = legacyCopy(text)
    }
    setFailed(!ok)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    }
    return ok
  }

  return { copied, failed, copy }
}
