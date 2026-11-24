import { useState } from 'react'

/** Chép chữ vào bộ nhớ tạm. `copied` bật trong 2,5 giây để nút đổi chữ thành "Đã chép". */
export function useCopy() {
  const [copied, setCopied] = useState(false)
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
      return true
    } catch {
      return false
    }
  }
  return { copied, copy }
}
