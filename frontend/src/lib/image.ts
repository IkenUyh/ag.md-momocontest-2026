// Nén ảnh chụp màn hình ngay trên điện thoại trước khi gửi, để tải lên nhanh trên 4G.
// Ảnh chat thường dài và hẹp, nên giới hạn theo chiều ngang để chữ vẫn đủ rõ cho AI đọc.

const MAX_WIDTH = 1080
const MAX_PIXELS = 4_000_000
const QUALITY = 0.85
/** Ảnh nhỏ hơn mức này và đã đúng định dạng thì gửi nguyên, khỏi nén lại */
const SKIP_BELOW_BYTES = 600 * 1024

const SENDABLE = ['image/jpeg', 'image/png', 'image/webp']

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('decode'))
    }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
}

/**
 * Thu nhỏ và đổi ảnh sang JPEG. Trả ảnh gốc nếu ảnh đã nhỏ, hoặc nếu nén xong lại nặng hơn.
 * Ném lỗi khi trình duyệt không mở được ảnh (ví dụ định dạng lạ).
 */
export async function compressImage(file: File): Promise<File> {
  const sendable = SENDABLE.includes(file.type)
  if (sendable && file.size <= SKIP_BELOW_BYTES) return file

  const img = await loadImage(file)
  const w0 = img.naturalWidth
  const h0 = img.naturalHeight
  if (!w0 || !h0) throw new Error('decode')

  const scale = Math.min(1, MAX_WIDTH / w0, Math.sqrt(MAX_PIXELS / (w0 * h0)))
  const w = Math.max(1, Math.round(w0 * scale))
  const h = Math.max(1, Math.round(h0 * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  // Nền trắng để ảnh PNG trong suốt không thành nền đen khi đổi sang JPEG
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)

  const blob = await toBlob(canvas)
  if (!blob) return file
  if (sendable && blob.size >= file.size) return file
  const name = file.name.replace(/\.[^.]+$/, '') || 'anh-chup'
  return new File([blob], `${name}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
}
