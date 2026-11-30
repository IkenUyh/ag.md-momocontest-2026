import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { compressImage } from './image.ts'

const globals = globalThis as unknown as Record<string, unknown>
const originalCreateObjectURL = URL.createObjectURL
const originalRevokeObjectURL = URL.revokeObjectURL
const originalImage = globals.Image
const originalDocument = globals.document

/** Tạo bytes JPEG tối thiểu (có thể chèn đoạn APP1/Exif để giả lập ảnh chụp từ điện thoại). */
function makeMinimalJpeg(opts: { withExif?: boolean } = {}): Uint8Array<ArrayBuffer> {
  const soi = [0xff, 0xd8]
  const app0 = [
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01,
    0x00, 0x00,
  ]
  const exifText = [...Buffer.from('Exif\0\0GPS-10.77-106.70', 'ascii')]
  const app1 = opts.withExif ? [0xff, 0xe1, 0x00, exifText.length + 2, ...exifText] : []
  const sof0 = [0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00]
  const sos = [0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00, 0x7f]
  const eoi = [0xff, 0xd9]
  const bytes = new Uint8Array(
    soi.length + app0.length + app1.length + sof0.length + sos.length + eoi.length,
  )
  bytes.set([...soi, ...app0, ...app1, ...sof0, ...sos, ...eoi])
  return bytes
}

function hasExifMarker(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xe1) return true
  }
  return Buffer.from(bytes).includes(Buffer.from('Exif\0\0', 'ascii'))
}

function installDomStubs(opts: {
  naturalWidth: number
  naturalHeight: number
  encode: (quality: number, w: number, h: number) => Blob | null
  hasContext?: boolean
}) {
  const drawCalls: Array<{ w: number; h: number }> = []
  const encodeQualities: number[] = []
  const revokedUrls: string[] = []

  URL.createObjectURL = () => 'blob:mock-image'
  URL.revokeObjectURL = (url: string) => {
    revokedUrls.push(url)
  }

  globals.Image = class MockImage {
    naturalWidth = opts.naturalWidth
    naturalHeight = opts.naturalHeight
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    set src(_value: string) {
      queueMicrotask(() => this.onload?.())
    }
  }

  globals.document = {
    createElement(tag: string) {
      assert.equal(tag, 'canvas')
      const canvas = {
        width: 0,
        height: 0,
        getContext(type: string) {
          assert.equal(type, '2d')
          if (opts.hasContext === false) return null
          return {
            fillStyle: '',
            fillRect: () => {},
            drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) => {
              drawCalls.push({ w, h })
            },
          }
        },
        toBlob(cb: (blob: Blob | null) => void, mime: string, quality: number) {
          assert.equal(mime, 'image/jpeg')
          encodeQualities.push(quality)
          cb(opts.encode(quality, canvas.width, canvas.height))
        },
      }
      return canvas
    },
  }

  return { drawCalls, encodeQualities, revokedUrls }
}

afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL
  URL.revokeObjectURL = originalRevokeObjectURL
  if (originalImage === undefined) delete globals.Image
  else globals.Image = originalImage
  if (originalDocument === undefined) delete globals.document
  else globals.document = originalDocument
})

describe('compressImage', () => {
  it('luôn vẽ lại qua canvas và xóa sạch EXIF dù ảnh JPEG nhỏ hơn 600 KB', async () => {
    const rawWithExif = makeMinimalJpeg({ withExif: true })
    assert.equal(hasExifMarker(rawWithExif), true)
    const input = new File([rawWithExif], 'chat-gps.jpg', { type: 'image/jpeg' })
    assert.ok(input.size < 600 * 1024)

    const cleanJpeg = makeMinimalJpeg({ withExif: false })
    const { drawCalls, encodeQualities, revokedUrls } = installDomStubs({
      naturalWidth: 720,
      naturalHeight: 1280,
      encode: () => new Blob([cleanJpeg], { type: 'image/jpeg' }),
    })

    const out = await compressImage(input)
    const outBytes = new Uint8Array(await out.arrayBuffer())

    assert.equal(drawCalls.length, 1)
    assert.deepEqual(drawCalls[0], { w: 720, h: 1280 })
    assert.deepEqual(encodeQualities, [0.85])
    assert.deepEqual(revokedUrls, ['blob:mock-image'])
    assert.equal(out.type, 'image/jpeg')
    assert.equal(out.name, 'chat-gps.jpg')
    assert.equal(hasExifMarker(outBytes), false)
  })

  it('hạ chất lượng về 0.82 khi ảnh nhỏ nén ở 0.85 bị nặng hơn bản gốc và vẫn không trả ảnh thô', async () => {
    const rawWithExif = makeMinimalJpeg({ withExif: true })
    const input = new File([rawWithExif], 'screenshot.png', { type: 'image/png' })
    const cleanSmall = makeMinimalJpeg({ withExif: false })
    const cleanLarge = new Uint8Array(cleanSmall.length + 128)
    cleanLarge.set(cleanSmall)

    const { encodeQualities } = installDomStubs({
      naturalWidth: 600,
      naturalHeight: 900,
      encode: (quality) =>
        new Blob([quality >= 0.85 ? cleanLarge : cleanSmall], { type: 'image/jpeg' }),
    })

    const out = await compressImage(input)
    const outBytes = new Uint8Array(await out.arrayBuffer())

    assert.deepEqual(encodeQualities, [0.85, 0.82])
    assert.equal(out.type, 'image/jpeg')
    assert.equal(out.name, 'screenshot.jpg')
    assert.equal(out.size, cleanSmall.length)
    assert.equal(hasExifMarker(outBytes), false)
  })

  it('thu nhỏ ảnh lớn vượt MAX_WIDTH và MAX_PIXELS', async () => {
    const input = new File([makeMinimalJpeg()], 'large.jpeg', { type: 'image/jpeg' })
    const { drawCalls } = installDomStubs({
      naturalWidth: 2160,
      naturalHeight: 8000,
      encode: () => new Blob([makeMinimalJpeg()], { type: 'image/jpeg' }),
    })

    await compressImage(input)
    assert.equal(drawCalls.length, 1)
    const { w, h } = drawCalls[0]
    assert.ok(w <= 1080)
    assert.ok(w * h <= 4_000_000)
  })

  it('ném lỗi thay vì trả ảnh gốc nếu canvas không mã hóa được', async () => {
    const input = new File([makeMinimalJpeg({ withExif: true })], 'broken.jpg', {
      type: 'image/jpeg',
    })
    installDomStubs({
      naturalWidth: 500,
      naturalHeight: 500,
      hasContext: false,
      encode: () => null,
    })

    await assert.rejects(() => compressImage(input), /encode/)
  })
})
