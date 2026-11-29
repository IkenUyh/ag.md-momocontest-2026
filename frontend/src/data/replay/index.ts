import type { Channel, RiskLevel, ScenarioRef, StepRef, TransferVerdict } from '../../api/types'

/** Một vụ dựng lại theo bài báo. Lời thoại do đội viết lại, `based_on` là điều bài báo nói. */
export interface ReplayCase {
  id: string
  title: string
  channel: Channel
  contact: string
  source: { outlet: string; headline: string; date: string; url: string }
  victim: string
  /** `prefix` là chữ bài báo dùng trước số tiền: "gần", "hơn", "khoảng" */
  loss: { total: number | null; prefix?: string; note: string }
  /** Vì sao nạn nhân tin, theo bài báo */
  cause?: string
  /** Vụ việc kết thúc ra sao: bắt, khởi tố, chặn kịp, lấy lại tiền... */
  outcome?: { label: string; text: string }
  /** Kịch bản trong thư viện mà vụ này nên khớp, null nếu nằm ngoài thư viện */
  expected_scenario: string | null
  turns: ReplayTurn[]
}

export interface ReplayTurn {
  when: string
  based_on: string
  messages: { sender: 'me' | 'other'; text: string }[]
  /** Có ở lượt nạn nhân chuyển tiền lần đầu */
  transfer?: {
    amount: number
    amount_note: string
    recipient_name: string
    recipient_account: string
    note: string
    answers: string[]
    /** Nạn nhân định chuyển nhưng được chặn kịp, tiền không đi */
    stopped?: boolean
  }
}

/** Kết quả chạy `tools/replay/run.py` qua API thật */
export interface ReplayResult {
  id: string
  generated_at: string
  model: string | null
  mock: boolean
  turns: ReplayTurnResult[]
  transfer: {
    turn: number
    status: 'pass' | 'question' | 'verdict'
    questions: string[]
    verdict: TransferVerdict | null
    seconds: number
  } | null
}

export interface ReplayTurnResult {
  /** Mức rủi ro của riêng lượt này */
  risk_level: RiskLevel
  /** Mức rủi ro của cả hồ sơ sau lượt này */
  case_risk_level: RiskLevel
  scenario: ScenarioRef | null
  current_step: StepRef | null
  next_step_prediction: string | null
  flagged: string[]
  advice: string | null
  analysis_source: 'primary' | 'fallback'
  seconds: number
  prediction: {
    text: string
    status: 'pending' | 'confirmed' | 'missed'
    /** Lượt (đếm từ 0) làm dự đoán thành sự thật */
    confirmed_turn: number | null
  } | null
}

const caseFiles = import.meta.glob<ReplayCase>('./*.case.json', { eager: true, import: 'default' })
const resultFiles = import.meta.glob<ReplayResult>('./*.result.json', {
  eager: true,
  import: 'default',
})

export const REPLAY_CASES: ReplayCase[] = Object.values(caseFiles).sort((a, b) =>
  b.source.date.localeCompare(a.source.date),
)

const RESULTS = new Map(Object.values(resultFiles).map((r) => [r.id, r]))

export function getReplay(id: string): { data: ReplayCase; result: ReplayResult | null } | null {
  const data = REPLAY_CASES.find((c) => c.id === id)
  return data ? { data, result: RESULTS.get(id) ?? null } : null
}

export function transferTurn(c: ReplayCase): number | null {
  const i = c.turns.findIndex((t) => t.transfer)
  return i === -1 ? null : i
}

/** Số tiền mất kèm chữ bài báo dùng, ví dụ "gần 1.000.000.000 đ". Null nếu bài không nêu. */
export function lossLabel(loss: ReplayCase['loss'], format: (n: number) => string): string | null {
  if (loss.total === null) return null
  return loss.prefix ? `${loss.prefix} ${format(loss.total)}` : format(loss.total)
}

/** Lượt đầu tiên (đếm từ 0) hồ sơ lên mức nguy hiểm, null nếu chưa bao giờ */
export function firstDangerTurn(r: ReplayResult): number | null {
  const i = r.turns.findIndex((t) => t.case_risk_level === 'danger')
  return i === -1 ? null : i
}
