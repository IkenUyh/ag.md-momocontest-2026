import type { ScenariosResponse } from '../api/types.ts'

export type WaitingStep = {
  label: string
  /** Mốc thời gian ước lượng phía giao diện (giây) để chuyển sang bước này */
  afterSec: number
}

export type LongWaitHint = {
  /** Hiện dòng nhắc khi thời gian chờ vượt quá mốc giây này */
  afterSec: number
  message: string
}

export const TIP_ROTATE_MS = 7000
export const CP2_TYPING_SHIMMER_DELAY_MS = 4000

export const CP1_WAITING_STEPS: readonly WaitingStep[] = [
  { label: 'Đang đọc tin nhắn', afterSec: 0 },
  { label: 'Đang so với 7 chiêu lừa', afterSec: 6 },
  { label: 'Đang xem bạn ở bước mấy', afterSec: 18 },
  { label: 'Đang soạn lời khuyên', afterSec: 35 },
]

export const CP1_LONG_WAIT_HINTS: readonly LongWaitHint[] = [
  { afterSec: 20, message: 'Ảnh nhiều tin nhắn nên lâu hơn một chút' },
  { afterSec: 45, message: 'Sắp xong, bạn chờ thêm chút nhé' },
]

export const REPORT_WAITING_STEPS: readonly WaitingStep[] = [
  { label: 'Đang đọc hồ sơ', afterSec: 0 },
  { label: 'Đang soạn đơn', afterSec: 5 },
]

export const REPORT_LONG_WAIT_HINTS: readonly LongWaitHint[] = [
  { afterSec: 20, message: 'Hồ sơ nhiều chi tiết nên lâu hơn một chút' },
  { afterSec: 45, message: 'Sắp xong, bạn chờ thêm chút nhé' },
]

export const FALLBACK_ANTI_SCAM_TIPS: readonly string[] = [
  'Công an không bao giờ gọi điện đòi bạn chuyển tiền xác minh.',
  'Ai dặn bạn giữ bí mật với người thân thì nên dừng lại ngay.',
  'Không đọc mã OTP và không cài ứng dụng từ đường link lạ.',
  'Người quen nhắn mượn tiền gấp, bạn gọi điện thoại thường để hỏi lại.',
  'Không có việc nhẹ hay kèo đầu tư nào bắt bạn nạp tiền trước mới được rút.',
  'Lỡ chuyển tiền cho kẻ gian, bạn gọi ngay tổng đài ví và ngân hàng để tra soát.',
]

const MAX_SHORT_TIP_LENGTH = 115

/** Tính chỉ số bước đang chạy dựa theo số giây đã chờ. */
export function getActiveStepIndex(elapsedSec: number, steps: readonly WaitingStep[]): number {
  if (steps.length === 0) return 0
  let active = 0
  for (let i = 0; i < steps.length; i += 1) {
    if (elapsedSec >= steps[i].afterSec) {
      active = i
    }
  }
  return Math.min(Math.max(active, 0), steps.length - 1)
}

/** Trả về lời nhắc chờ lâu ở mốc lớn nhất đã vượt qua. */
export function getLongWaitHint(elapsedSec: number, hints: readonly LongWaitHint[]): string | null {
  let matched: LongWaitHint | null = null
  for (const hint of hints) {
    if (elapsedSec > hint.afterSec && (!matched || hint.afterSec > matched.afterSec)) {
      matched = hint
    }
  }
  return matched ? matched.message : null
}

/** Rút gọn các lời khuyên từ cache kịch bản, không có thì dùng 6 mẹo sẵn. */
export function extractScenarioTips(scenarios: ScenariosResponse | undefined): string[] {
  const seen = new Set<string>()
  const all: string[] = []
  for (const item of scenarios?.items ?? []) {
    for (const raw of item.advice ?? []) {
      const tip = raw.trim()
      if (!tip || seen.has(tip)) continue
      seen.add(tip)
      all.push(tip)
    }
  }
  if (all.length === 0) return [...FALLBACK_ANTI_SCAM_TIPS]
  const shortTips = all.filter((tip) => tip.length <= MAX_SHORT_TIP_LENGTH)
  return shortTips.length >= 3 ? shortTips : all
}

/** Nhận diện lỗi chủ động hủy request (AbortController). */
export function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    return error.name === 'AbortError'
  }
  return error instanceof Error && error.name === 'AbortError'
}
