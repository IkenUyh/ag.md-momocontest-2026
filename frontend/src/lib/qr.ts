// Đọc và phân tích mã QR ngay trên trình duyệt, không gửi ảnh đi đâu.
// Ưu tiên BarcodeDetector có sẵn (Chrome Android), không có thì dùng thư viện jsQR.

export { classifyQrPayload, parseVietQr, type QrPayload, type VietQrData } from './vietqr'

type DetectorSource = ImageBitmap | HTMLVideoElement
type Detector = { detect(src: DetectorSource): Promise<Array<{ rawValue: string }>> }
type DetectorCtor = new (opts: { formats: string[] }) => Detector
type JsQrFn = (typeof import('jsqr'))['default']

let jsQrLoader: Promise<JsQrFn> | null = null

async function getJsQr(): Promise<JsQrFn> {
  if (!jsQrLoader) {
    jsQrLoader = import('jsqr').then((m) => m.default)
  }
  return jsQrLoader
}

async function loadBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file)
}

async function withBarcodeDetector(src: DetectorSource): Promise<string | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
  if (!Ctor) return null
  try {
    const found = await new Ctor({ formats: ['qr_code'] }).detect(src)
    return found[0]?.rawValue ?? null
  } catch {
    return null
  }
}

async function withJsQr(bitmap: ImageBitmap): Promise<string | null> {
  const jsQR = await getJsQr()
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

/** Trả nội dung mã QR từ tệp ảnh, hoặc null nếu không tìm thấy mã trong ảnh. */
export async function decodeQr(file: Blob): Promise<string | null> {
  const bitmap = await loadBitmap(file)
  try {
    return (await withBarcodeDetector(bitmap)) ?? (await withJsQr(bitmap))
  } finally {
    bitmap.close()
  }
}

/** Đọc một khung hình từ video camera đang chạy, trả null nếu chưa thấy mã QR. */
export async function decodeQrFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): Promise<string | null> {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null
  }
  const detected = await withBarcodeDetector(video)
  if (detected) return detected

  const jsQR = await getJsQr()
  const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
  const w = Math.max(1, Math.round(video.videoWidth * scale))
  const h = Math.max(1, Math.round(video.videoHeight * scale))
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  return jsQR(data, w, h)?.data ?? null
}
