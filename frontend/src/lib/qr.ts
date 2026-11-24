// Đọc mã QR từ ảnh ngay trên trình duyệt, không gửi ảnh đi đâu.
// Ưu tiên BarcodeDetector có sẵn (Chrome Android), không có thì dùng thư viện jsQR.

type Detector = { detect(src: ImageBitmap): Promise<Array<{ rawValue: string }>> }
type DetectorCtor = new (opts: { formats: string[] }) => Detector

async function loadBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file)
}

async function withBarcodeDetector(bitmap: ImageBitmap): Promise<string | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
  if (!Ctor) return null
  try {
    const found = await new Ctor({ formats: ['qr_code'] }).detect(bitmap)
    return found[0]?.rawValue ?? null
  } catch {
    return null
  }
}

async function withJsQr(bitmap: ImageBitmap): Promise<string | null> {
  const { default: jsQR } = await import('jsqr')
  // Thu nhỏ ảnh lớn để đọc nhanh hơn trên điện thoại
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(bitmap, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  return jsQR(data, w, h)?.data ?? null
}

/** Trả nội dung mã QR, hoặc null nếu không tìm thấy mã trong ảnh. */
export async function decodeQr(file: Blob): Promise<string | null> {
  const bitmap = await loadBitmap(file)
  try {
    return (await withBarcodeDetector(bitmap)) ?? (await withJsQr(bitmap))
  } finally {
    bitmap.close()
  }
}
