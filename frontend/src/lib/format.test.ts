import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatLatencySeconds, formatPercent, numberToVietnameseWords } from './format.ts'

describe('numberToVietnameseWords', () => {
  it('đọc đúng các mốc số tiền cơ bản', () => {
    assert.equal(numberToVietnameseWords(0), 'Không đồng')
    assert.equal(numberToVietnameseWords(1_000_000), 'Một triệu đồng')
    assert.equal(numberToVietnameseWords(45_000_000), 'Bốn mươi lăm triệu đồng')
    assert.equal(
      numberToVietnameseWords(1_250_500),
      'Một triệu hai trăm năm mươi nghìn năm trăm đồng',
    )
  })

  it('đọc đúng các trường hợp linh, mốt, tư, lăm và tỷ', () => {
    assert.equal(numberToVietnameseWords(150_000), 'Một trăm năm mươi nghìn đồng')
    assert.equal(numberToVietnameseWords(21_000), 'Hai mươi mốt nghìn đồng')
    assert.equal(numberToVietnameseWords(15_000), 'Mười lăm nghìn đồng')
    assert.equal(numberToVietnameseWords(105), 'Một trăm linh năm đồng')
    assert.equal(numberToVietnameseWords(1_005_000), 'Một triệu không trăm linh năm nghìn đồng')
    assert.equal(numberToVietnameseWords(1_000_000_000), 'Một tỷ đồng')
  })

  it('xử lý an toàn số âm hoặc NaN', () => {
    assert.equal(numberToVietnameseWords(-500), 'Không đồng')
    assert.equal(numberToVietnameseWords(Number.NaN), 'Không đồng')
  })
})

describe('formatLatencySeconds và formatPercent', () => {
  it('định dạng đúng độ trễ theo giây và giá trị rỗng', () => {
    assert.equal(formatLatencySeconds(null), '—')
    assert.equal(formatLatencySeconds(0), '0,0s')
    assert.equal(formatLatencySeconds(0.02), '< 0,1s')
    assert.equal(formatLatencySeconds(1.85), '1,9s')
    assert.equal(formatLatencySeconds(6.4), '6,4s')
  })

  it('định dạng đúng tỷ lệ phần trăm', () => {
    assert.equal(formatPercent(0), '0%')
    assert.equal(formatPercent(0.125), '12,5%')
    assert.equal(formatPercent(1), '100%')
  })
})
