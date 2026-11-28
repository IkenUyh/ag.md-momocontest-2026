import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { classifyQrPayload, parseVietQr } from './vietqr.ts'

function tlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`
}

function buildVietQr(opts: {
  bin: string
  account: string
  amount?: number
  name?: string
  note?: string
}): string {
  const beneficiary = tlv('00', opts.bin) + tlv('01', opts.account)
  const tag38 = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA')
  let body = tlv('00', '01') + tlv('01', opts.amount ? '12' : '11') + tlv('38', tag38)
  body += tlv('53', '704')
  if (opts.amount !== undefined) body += tlv('54', String(opts.amount))
  body += tlv('58', 'VN')
  if (opts.name) body += tlv('59', opts.name)
  if (opts.note) body += tlv('62', tlv('08', opts.note))
  return `${body}6304ABCD`
}

describe('parseVietQr', () => {
  it('tách đủ BIN, STK, số tiền, tên và nội dung từ chuỗi VietQR đầy đủ', () => {
    const raw = buildVietQr({
      bin: '970401',
      account: '000011112222',
      amount: 45_000_000,
      name: 'TRAN VAN GIA',
      note: 'chuyen tien xac minh',
    })
    assert.deepEqual(parseVietQr(raw), {
      bin: '970401',
      account: '000011112222',
      amount: 45_000_000,
      recipientName: 'TRAN VAN GIA',
      note: 'chuyen tien xac minh',
    })
  })

  it('tách được VietQR tĩnh không có số tiền và lời nhắn', () => {
    const raw = buildVietQr({ bin: '970402', account: '000022223333' })
    assert.deepEqual(parseVietQr(raw), {
      bin: '970402',
      account: '000022223333',
    })
  })

  it('trả null cho URL hoặc chuỗi TLV sai định dạng', () => {
    assert.equal(parseVietQr('https://cong-an-xacminh.example/app.apk'), null)
    assert.equal(parseVietQr('00020138041234'), null)
    assert.equal(parseVietQr(''), null)
  })
})

describe('classifyQrPayload', () => {
  it('nhận diện link độc hại và VietQR đúng loại', () => {
    const linkPayload = classifyQrPayload('https://cong-an-xacminh.example/app.apk')
    assert.deepEqual(linkPayload, {
      kind: 'link',
      url: 'https://cong-an-xacminh.example/app.apk',
    })

    const qr = buildVietQr({ bin: '970401', account: '000011112222', amount: 150_000 })
    const qrPayload = classifyQrPayload(qr)
    assert.equal(qrPayload.kind, 'vietqr')
    if (qrPayload.kind === 'vietqr') {
      assert.equal(qrPayload.data.account, '000011112222')
      assert.equal(qrPayload.data.amount, 150_000)
    }
  })

  it('trả về text cho chuỗi thường không phải link hay VietQR', () => {
    assert.deepEqual(classifyQrPayload('xin chao'), { kind: 'text', text: 'xin chao' })
  })
})
