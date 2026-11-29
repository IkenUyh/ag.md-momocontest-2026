import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ScenariosResponse } from '../api/types.ts'
import {
  CP1_LONG_WAIT_HINTS,
  CP1_WAITING_STEPS,
  FALLBACK_ANTI_SCAM_TIPS,
  REPORT_WAITING_STEPS,
  extractScenarioTips,
  getActiveStepIndex,
  getLongWaitHint,
  isAbortError,
} from './aiWait.ts'

describe('getActiveStepIndex', () => {
  it('chuyển đúng bước CP1 theo số giây đã chờ', () => {
    assert.equal(getActiveStepIndex(0, CP1_WAITING_STEPS), 0)
    assert.equal(getActiveStepIndex(2, CP1_WAITING_STEPS), 0)
    assert.equal(getActiveStepIndex(6, CP1_WAITING_STEPS), 1)
    assert.equal(getActiveStepIndex(12, CP1_WAITING_STEPS), 1)
    assert.equal(getActiveStepIndex(18, CP1_WAITING_STEPS), 2)
    assert.equal(getActiveStepIndex(25, CP1_WAITING_STEPS), 2)
    assert.equal(getActiveStepIndex(35, CP1_WAITING_STEPS), 3)
    assert.equal(getActiveStepIndex(50, CP1_WAITING_STEPS), 3)
  })

  it('chuyển đúng bước cho màn chờ soạn đơn', () => {
    assert.equal(getActiveStepIndex(0, REPORT_WAITING_STEPS), 0)
    assert.equal(getActiveStepIndex(4, REPORT_WAITING_STEPS), 0)
    assert.equal(getActiveStepIndex(5, REPORT_WAITING_STEPS), 1)
    assert.equal(getActiveStepIndex(10, REPORT_WAITING_STEPS), 1)
  })

  it('xử lý an toàn danh sách rỗng hoặc số âm', () => {
    assert.equal(getActiveStepIndex(-3, CP1_WAITING_STEPS), 0)
    assert.equal(getActiveStepIndex(10, []), 0)
  })
})

describe('getLongWaitHint', () => {
  it('hiện đúng câu nhắc khi quá 20 giây và quá 45 giây', () => {
    assert.equal(getLongWaitHint(0, CP1_LONG_WAIT_HINTS), null)
    assert.equal(getLongWaitHint(20, CP1_LONG_WAIT_HINTS), null)
    assert.equal(
      getLongWaitHint(21, CP1_LONG_WAIT_HINTS),
      'Ảnh nhiều tin nhắn nên lâu hơn một chút',
    )
    assert.equal(
      getLongWaitHint(25, CP1_LONG_WAIT_HINTS),
      'Ảnh nhiều tin nhắn nên lâu hơn một chút',
    )
    assert.equal(
      getLongWaitHint(45, CP1_LONG_WAIT_HINTS),
      'Ảnh nhiều tin nhắn nên lâu hơn một chút',
    )
    assert.equal(getLongWaitHint(46, CP1_LONG_WAIT_HINTS), 'Sắp xong, bạn chờ thêm chút nhé')
    assert.equal(getLongWaitHint(50, CP1_LONG_WAIT_HINTS), 'Sắp xong, bạn chờ thêm chút nhé')
  })
})

describe('extractScenarioTips', () => {
  it('dùng 6 mẹo mặc định khi chưa có cache scenarios', () => {
    const tips = extractScenarioTips(undefined)
    assert.equal(tips.length, 6)
    assert.deepEqual(tips, FALLBACK_ANTI_SCAM_TIPS)
  })

  it('lọc trùng và ưu tiên câu ngắn khi cache có đủ câu ngắn', () => {
    const data: ScenariosResponse = {
      items: [
        {
          id: 'a',
          name: 'A',
          summary: 'A',
          steps: [],
          verification_questions: [],
          advice: [
            '  Đừng nạp thêm tiền để mở khóa.  ',
            'Đừng nạp thêm tiền để mở khóa.',
            'Công an không yêu cầu chuyển tiền xác minh.',
            'Không đọc mã OTP cho người lạ.',
            'Đây là một câu khuyên rất dài vượt quá ngưỡng một trăm mười lăm ký tự để kiểm tra bộ lọc ưu tiên câu ngắn hiển thị gọn trên màn hình điện thoại nhỏ.',
          ],
        },
      ],
    }
    const tips = extractScenarioTips(data)
    assert.deepEqual(tips, [
      'Đừng nạp thêm tiền để mở khóa.',
      'Công an không yêu cầu chuyển tiền xác minh.',
      'Không đọc mã OTP cho người lạ.',
    ])
  })

  it('giữ toàn bộ advice đã lọc nếu ít hơn 3 câu ngắn', () => {
    const longOnly =
      'Đây là câu khuyên duy nhất rất dài vượt quá ngưỡng một trăm mười lăm ký tự nhưng vẫn phải giữ lại vì không đủ ba câu ngắn.'
    const data: ScenariosResponse = {
      items: [
        {
          id: 'b',
          name: 'B',
          summary: 'B',
          steps: [],
          verification_questions: [],
          advice: ['Ngắn 1.', longOnly],
        },
      ],
    }
    assert.deepEqual(extractScenarioTips(data), ['Ngắn 1.', longOnly])
  })
})

describe('isAbortError', () => {
  it('nhận diện đúng AbortError và bỏ qua lỗi khác', () => {
    assert.equal(isAbortError(new DOMException('Đã hủy', 'AbortError')), true)
    const err = new Error('aborted')
    err.name = 'AbortError'
    assert.equal(isAbortError(err), true)
    assert.equal(isAbortError(new Error('other')), false)
    assert.equal(isAbortError(null), false)
  })
})
