// Nén ảnh chụp màn hình ngay trên điện thoại trước khi gửi, để tải lên nhanh trên 4G
// và xóa sạch siêu dữ liệu EXIF (GPS, tên thiết bị, thời gian chụp) qua bước vẽ lại trên canvas.
// Ảnh chat thường dài và hẹp, nên giới hạn theo chiều ngang để chữ vẫn đủ rõ cho AI đọc.

const MAX_WIDTH = 1080
const MAX_PIXELS = 4_000_000
const QUALITY = 0.85
const FALLBACK_QUALITY = 0.82

type ImageLike = {
  naturalWidth: number
  naturalHeight: number
  onload: (() => void) | null
  onerror: (() => void) | null
  src: string
}

type Canvas2DContext = {
  fillStyle: string
  fillRect(x: number, y: number, w: number, h: number): void
  drawImage(image: ImageLike, dx: number, dy: number, dw: number, dh: number): void
}

type CanvasLike = {
  width: number
  height: number
  getContext(type: '2d'): Canvas2DContext | null
  toBlob(callback: (blob: Blob | null) => void, type: string, quality: number): void
}

type BrowserImageEnv = {
  Image: new () => ImageLike
  document: { createElement(tag: 'canvas'): CanvasLike }
}

function getImageEnv(): BrowserImageEnv {
  return globalThis as unknown as BrowserImageEnv
}

function loadImage(file: Blob): Promise<ImageLike> {
  const { Image: ImageCtor } = getImageEnv()
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new ImageCtor()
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

function toBlob(canvas: CanvasLike, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

/**
 * Vẽ lại ảnh qua canvas và xuất JPEG mới để thu nhỏ kích thước lẫn xóa sạch EXIF.
 * Nếu chất lượng mặc định làm ảnh nhỏ phình dung lượng, thử hạ nhẹ về 0.82 để giữ gọn.
 * Ném lỗi khi trình duyệt không mở hoặc không mã hóa được ảnh.
 */
export async function compressImage(file: File): Promise<File> {
  const img = await loadImage(file)
  const w0 = img.naturalWidth
  const h0 = img.naturalHeight
  if (!w0 || !h0) throw new Error('decode')

  const scale = Math.min(1, MAX_WIDTH / w0, Math.sqrt(MAX_PIXELS / (w0 * h0)))
  const w = Math.max(1, Math.round(w0 * scale))
  const h = Math.max(1, Math.round(h0 * scale))
  const canvas = getImageEnv().document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('encode')
  // Nền trắng để ảnh PNG trong suốt không thành nền đen khi đổi sang JPEG
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)

  let blob = await toBlob(canvas, QUALITY)
  if (!blob) throw new Error('encode')
  if (blob.size > file.size) {
    const smaller = await toBlob(canvas, FALLBACK_QUALITY)
    if (smaller && smaller.size < blob.size) {
      blob = smaller
    }
  }
  const name = file.name.replace(/\.[^.]+$/, '') || 'anh-chup'
  return new File([blob], `${name}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
}
