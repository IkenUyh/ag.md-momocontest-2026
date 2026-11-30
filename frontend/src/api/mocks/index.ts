// API giả chạy hoàn toàn trên trình duyệt, dữ liệu sống trong bộ nhớ (tải lại trang là mất).
// Hình dạng dữ liệu theo docs/api-contract.md, độ trễ ngẫu nhiên 600–1500 ms.

import { ApiError, type Api } from '../client'
import type {
  AddEvidenceInput,
  Analysis,
  Case,
  CaseSummary,
  ClusterReviewStatus,
  Evidence,
  OpsCase,
  OpsCluster,
  OpsMetricsResponse,
  Prediction,
  RiskLevel,
  ScenarioCount,
  ScenarioRef,
  ShareSummary,
  TransferHistoryItem,
  TransferOutcome,
  TransferStatus,
  TransferStepResponse,
} from '../types'
import {
  analysis,
  casePolice,
  initialCases,
  policeScenario,
  safeTextAnalysis,
  POLICE_STEPS,
} from './data'
import { buildReport } from './report'
import { buildMockLookup } from './lookup'
import { MOCK_SCENARIOS } from './scenarios'
import { QUESTIONS, RISKY_AMOUNT, SAFE_FIRST_ANSWER } from './transfers'
import { formatTimeAndDate } from '../../lib/format'

const RISK_ORDER: RiskLevel[] = ['safe', 'check', 'danger']

function slowDelayMs(defaultMs: number): number | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('slow')
  if (!raw) return null
  const n = Number(raw)
  if (n === 1) return defaultMs
  if (Number.isFinite(n) && n > 1) return Math.min(n, 120) * 1000
  return null
}

function delay(ms = 600 + Math.random() * 900, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Đã hủy yêu cầu', 'AbortError'))
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Đã hủy yêu cầu', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Giờ hiện tại dạng ISO 8601 +07:00 */
function nowVn(): string {
  const d = new Date(Date.now() + 7 * 3600_000)
  return d.toISOString().replace(/\.\d{3}Z$/, '+07:00')
}

function addDays(iso: string, days: number): string {
  const d = new Date(new Date(iso).getTime() + days * 86400_000 + 7 * 3600_000)
  return d.toISOString().replace(/\.\d{3}Z$/, '+07:00')
}

let seq = 0
function newId(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}-${seq}`
}

const clone = <T>(v: T): T => structuredClone(v)

// ---------- Kho dữ liệu trong bộ nhớ ----------

const cases = new Map<string, Case>(initialCases.map((c) => [c.id, clone(c)]))
const predictionMeta = new Map<string, { scenarioId: string; predictedStepIndex: number }>()

function predictionKey(caseId: string, createdAt: string, text: string): string {
  return `${caseId}|${createdAt}|${text}`
}

predictionMeta.set(
  predictionKey('demo-cong-an', '2026-11-23T10:05:00+07:00', casePolice.predictions[0].text),
  { scenarioId: 'gia-danh-cong-an', predictedStepIndex: 4 },
)
predictionMeta.set(
  predictionKey('demo-dau-tu', '2026-11-22T21:40:00+07:00', initialCases[1].predictions[0].text),
  { scenarioId: 'dau-tu-sinh-loi', predictedStepIndex: 5 },
)

function findCase(id: string): Case {
  const c = cases.get(id)
  if (!c) throw new ApiError('CASE_NOT_FOUND', 'Không tìm thấy hồ sơ này.', 404)
  return c
}

function toSummary(c: Case): CaseSummary {
  const { evidence, analysis: _a, timeline: _t, predictions: _p, ...rest } = c
  return { ...rest, evidence_count: evidence.length }
}

// ---------- Phân tích giả cho bằng chứng mới ----------

const RISKY_WORDS =
  /chuyển|chuyen|tài khoản|tai khoan|công an|cong an|otp|mã xác|đầu tư|dau tu|trúng thưởng|phạt|bắt|tạm giữ|http|www\./i

const FINAL_STEP_ADVICE =
  'Đây là bước cuối của kịch bản. Dừng chuyển tiền và liên hệ công an, ngân hàng ngay.'
const FINAL_STEP_WARNING_PREFIX =
  'Hồ sơ này đã tới bước cuối của chiêu lừa, kẻ gian sắp đòi tiền. Bạn đừng chuyển tiền.\n\n'
const IMAGE_UNREADABLE_MSG =
  'Ảnh này mình không đọc được. Bạn chụp lại màn hình đoạn chat rồi gửi nhé.'
const MIN_IMAGE_DIM = 32

function asciiAt(buf: Uint8Array, start: number, end: number): string {
  let out = ''
  for (let i = start; i < end; i += 1) out += String.fromCharCode(buf[i])
  return out
}

function parsePngDims(buf: Uint8Array, dv: DataView): [number, number] {
  if (buf.length < 33 || dv.getUint32(8, false) !== 13 || asciiAt(buf, 12, 16) !== 'IHDR') {
    throw new Error('png')
  }
  const w = dv.getUint32(16, false)
  const h = dv.getUint32(20, false)
  let pos = 8
  let hasIdat = false
  let hasIend = false
  while (pos < buf.length) {
    if (pos + 12 > buf.length) throw new Error('png-chunk')
    const len = dv.getUint32(pos, false)
    const type = asciiAt(buf, pos + 4, pos + 8)
    const crcEnd = pos + 12 + len
    if (crcEnd > buf.length) throw new Error('png-eof')
    if (type === 'IDAT') hasIdat = true
    if (type === 'IEND') {
      hasIend = true
      break
    }
    pos = crcEnd
  }
  if (!hasIdat || !hasIend || w <= 0 || h <= 0) throw new Error('png-incomplete')
  return [w, h]
}

function parseJpegDims(buf: Uint8Array, dv: DataView): [number, number] {
  const sof = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
  ])
  const noLen = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9])
  let pos = 2
  let w = 0
  let h = 0
  let hasSos = false
  let hasEoi = false
  while (pos < buf.length) {
    if (buf[pos] !== 0xff) throw new Error('jpg-align')
    while (pos < buf.length && buf[pos] === 0xff) pos += 1
    if (pos >= buf.length) break
    const marker = buf[pos]
    pos += 1
    if (marker === 0x00) throw new Error('jpg-stuff')
    if (marker === 0xd9) {
      hasEoi = true
      break
    }
    if (noLen.has(marker)) continue
    if (pos + 2 > buf.length) throw new Error('jpg-len')
    const segLen = dv.getUint16(pos, false)
    if (segLen < 2 || pos + segLen > buf.length) throw new Error('jpg-seg')
    if (sof.has(marker)) {
      if (segLen < 7) throw new Error('jpg-sof')
      h = dv.getUint16(pos + 3, false)
      w = dv.getUint16(pos + 5, false)
    }
    if (marker === 0xda) {
      hasSos = true
      for (let i = pos + segLen; i < buf.length - 1; i += 1) {
        if (buf[i] === 0xff) {
          let j = i + 1
          while (j < buf.length && buf[j] === 0xff) j += 1
          if (j < buf.length && buf[j] === 0xd9) {
            hasEoi = true
            break
          }
        }
      }
      break
    }
    pos += segLen
  }
  if (w <= 0 || h <= 0 || !hasSos || !hasEoi) throw new Error('jpg-incomplete')
  return [w, h]
}

function parseWebpDims(buf: Uint8Array, dv: DataView): [number, number] {
  if (buf.length < 20) throw new Error('webp')
  const riffSize = dv.getUint32(4, true)
  if (riffSize < 12 || buf.length < riffSize + 8) throw new Error('webp-trunc')
  const chunk = asciiAt(buf, 12, 16)
  const chunkSize = dv.getUint32(16, true)
  if (20 + chunkSize > buf.length) throw new Error('webp-chunk')
  if (chunk === 'VP8 ') {
    if (
      chunkSize < 10 ||
      (buf[20] & 1) !== 0 ||
      buf[23] !== 0x9d ||
      buf[24] !== 0x01 ||
      buf[25] !== 0x2a
    ) {
      throw new Error('vp8')
    }
    return [dv.getUint16(26, true) & 0x3fff, dv.getUint16(28, true) & 0x3fff]
  }
  if (chunk === 'VP8L') {
    if (chunkSize < 5 || buf[20] !== 0x2f) throw new Error('vp8l')
    const bits = dv.getUint32(21, true)
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
  }
  if (chunk === 'VP8X') {
    if (chunkSize < 10) throw new Error('vp8x')
    const w = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1
    const h = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1
    return [w, h]
  }
  throw new Error('webp-type')
}

async function validateMockImage(file: File | Blob): Promise<void> {
  if (file.size > 10 * 1024 * 1024) {
    throw new ApiError(
      'FILE_TOO_LARGE',
      'Ảnh lớn quá 10 MB. Bạn chụp lại hoặc cắt bớt ảnh nhé.',
      413,
    )
  }
  if (file.size === 0) {
    throw new ApiError('IMAGE_UNREADABLE', IMAGE_UNREADABLE_MSG, 422)
  }
  const buf = new Uint8Array(await file.arrayBuffer())
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  const isWebp = buf.length >= 12 && asciiAt(buf, 0, 4) === 'RIFF' && asciiAt(buf, 8, 12) === 'WEBP'
  if (!isPng && !isJpeg && !isWebp) {
    throw new ApiError('UNSUPPORTED_FILE', 'Mình chỉ đọc được ảnh JPG, PNG hoặc WebP.', 415)
  }
  try {
    const [w, h] = isPng
      ? parsePngDims(buf, dv)
      : isJpeg
        ? parseJpegDims(buf, dv)
        : parseWebpDims(buf, dv)
    if (w < MIN_IMAGE_DIM || h < MIN_IMAGE_DIM) {
      throw new Error('too-small')
    }
  } catch {
    throw new ApiError('IMAGE_UNREADABLE', IMAGE_UNREADABLE_MSG, 422)
  }
}

function buildMockRecallPrediction(linked: Case | undefined): string {
  if (!linked) return ''
  const step = linked.current_step ?? linked.analysis?.current_step ?? null
  const atFinalStep = Boolean(step && step.index >= step.total)
  const latestPred = linked.predictions[0]
  if (latestPred) {
    const text = latestPred.text.trim()
    const meta = predictionMeta.get(
      predictionKey(linked.id, latestPred.created_at, latestPred.text),
    )
    const total = step?.total ?? MOCK_SCENARIOS.find((s) => s.id === meta?.scenarioId)?.steps.length
    const isFinalText = text.toLowerCase().includes('đây là bước cuối')
    const validStep =
      !meta || (meta.predictedStepIndex >= 1 && (!total || meta.predictedStepIndex <= total))
    if (text && !isFinalText && validStep && (!atFinalStep || latestPred.status === 'confirmed')) {
      return latestPred.status === 'confirmed'
        ? `Lúc ${formatTimeAndDate(latestPred.created_at)}, hồ sơ này đã báo trước: ${text.replace(/[.]+$/, '')}, và họ đã làm đúng như vậy.\n\n`
        : `Lúc ${formatTimeAndDate(latestPred.created_at)}, hồ sơ này đã báo trước: ${text}\n\n`
    }
  }
  if (atFinalStep) return FINAL_STEP_WARNING_PREFIX
  const nextPred = linked.analysis?.next_step_prediction?.trim()
  if (!nextPred || nextPred.toLowerCase().includes('đây là bước cuối')) return ''
  return `Lúc ${formatTimeAndDate(linked.updated_at)}, hồ sơ này đã báo trước: ${nextPred}\n\n`
}

function fakeAnalyze(input: AddEvidenceInput): Analysis {
  if (input.kind === 'image') {
    // Ảnh nào cũng giả như đọc ra đoạn chat giục chuyển tiền
    return analysis({
      messages: [
        {
          sender: 'other',
          text: 'Bà chuyển 45.000.000đ vào tài khoản tạm giữ 0000 1111 2222 để xác minh.',
        },
        {
          sender: 'other',
          text: 'Điều tra xong sẽ hoàn lại đủ, nhưng phải chuyển trước 17 giờ hôm nay.',
        },
      ],
      entities: { amounts: [45000000], accounts: ['0000 1111 2222'], links: [], phones: [] },
      scenario: policeScenario(0.93),
      current_step: { index: 5, total: POLICE_STEPS.length, name: POLICE_STEPS[4] },
      next_step_prediction: null,
      flagged_sentences: [
        {
          quote: 'chuyển 45.000.000đ vào tài khoản tạm giữ',
          tactic: 'Tài khoản "tạm giữ" không có thật',
          explanation: 'Công an không bao giờ yêu cầu người dân chuyển tiền để xác minh.',
        },
        {
          quote: 'phải chuyển trước 17 giờ hôm nay',
          tactic: 'Giục gấp',
          explanation: 'Hạn chót gấp để bạn không kịp hỏi người thân.',
        },
      ],
      risk_level: 'danger',
      advice: [
        FINAL_STEP_ADVICE,
        'Đừng chuyển tiền. Hãy gọi cho người thân hoặc công an phường ngay.',
      ],
      verification_question: 'Cho tôi số công văn, tôi mang đến công an phường đối chiếu trước.',
    })
  }

  const text = input.content.trim()
  if (!RISKY_WORDS.test(text)) {
    return { ...clone(safeTextAnalysis), messages: [{ sender: 'other', text }] }
  }

  if (/công an|cong an|tạm giữ|tam giu|lệnh bắt|lenh bat|bí mật|bi mat/i.test(text)) {
    return analysis({
      messages: [{ sender: 'other', text, step_index: 3, sent_at: null }],
      entities: { amounts: [], accounts: [], links: [], phones: [] },
      scenario: policeScenario(0.91),
      current_step: { index: 3, total: POLICE_STEPS.length, name: POLICE_STEPS[2] },
      next_step_prediction:
        'Kẻ gian sẽ đòi bạn chuyển tiền vào một "tài khoản tạm giữ" để chứng minh trong sạch.',
      flagged_sentences: [
        {
          quote: text.slice(0, 120),
          tactic: 'Giả danh cơ quan chức năng hoặc ép giữ bí mật',
          explanation:
            'Cơ quan công an không làm việc qua tin nhắn và không yêu cầu chuyển tiền xác minh.',
        },
      ],
      risk_level: 'danger',
      advice: ['Không chuyển tiền xác minh và không giữ bí mật với người thân.'],
      verification_question: 'Cho tôi số công văn, tôi mang đến công an phường đối chiếu trước.',
    })
  }

  const isLink = input.kind === 'link' || /https?:\/\//i.test(text)
  return analysis({
    messages: [{ sender: 'other', text }],
    entities: {
      amounts: [],
      accounts: [],
      links: isLink ? [text.match(/\S+:\/\/\S+/)?.[0] ?? text] : [],
      phones: [],
    },
    flagged_sentences: [
      {
        quote: text.slice(0, 80),
        tactic: 'Nhắc đến tiền hoặc thông tin nhạy cảm',
        explanation:
          'Tin nhắn có từ ngữ hay gặp trong lừa đảo. Cần thêm bằng chứng để biết rõ hơn.',
      },
    ],
    risk_level: 'check',
    advice: ['Chưa đủ thông tin để kết luận. Bạn thêm ảnh chụp đoạn chat để AI xem kỹ hơn.'],
    verification_question: 'Bạn thử gọi điện thoại trực tiếp cho người này để hỏi lại.',
    link_checks: isLink
      ? [
          {
            url: text,
            verdict: 'unknown',
            reason: 'Chưa có dữ liệu về tên miền này. Đừng nhập mật khẩu hay mã OTP vào trang.',
          },
        ]
      : [],
  })
}

function mergeIntoCase(c: Case, ev: Evidence) {
  const a = ev.analysis
  c.evidence.push(ev)
  const prev = c.analysis
  const risk =
    RISK_ORDER[Math.max(RISK_ORDER.indexOf(c.risk_level), RISK_ORDER.indexOf(a.risk_level))]
  const scenario = a.scenario ?? prev?.scenario ?? null
  const currentStep =
    a.current_step && (!prev?.current_step || a.current_step.index >= prev.current_step.index)
      ? a.current_step
      : (prev?.current_step ?? null)

  const atFinalStep = Boolean(currentStep && currentStep.index >= currentStep.total)

  c.analysis = analysis({
    messages: [...(prev?.messages ?? []), ...a.messages],
    entities: {
      amounts: [...(prev?.entities.amounts ?? []), ...a.entities.amounts],
      accounts: [...(prev?.entities.accounts ?? []), ...a.entities.accounts],
      links: [...(prev?.entities.links ?? []), ...a.entities.links],
      phones: [...(prev?.entities.phones ?? []), ...a.entities.phones],
    },
    scenario,
    current_step: currentStep,
    next_step_prediction: atFinalStep
      ? null
      : (a.next_step_prediction ?? prev?.next_step_prediction ?? null),
    flagged_sentences: [...(prev?.flagged_sentences ?? []), ...a.flagged_sentences],
    risk_level: risk,
    advice: a.risk_level === 'safe' && prev ? prev.advice : a.advice,
    verification_question: a.verification_question ?? prev?.verification_question ?? null,
    link_checks: [...(prev?.link_checks ?? []), ...a.link_checks],
  })
  c.risk_level = risk
  c.scenario = scenario
  c.current_step = currentStep
  c.updated_at = ev.created_at
  const quotes = a.flagged_sentences.map((f) => f.quote)
  for (const m of a.messages) {
    c.timeline.push({
      evidence_id: ev.id,
      sender: m.sender,
      text: m.text,
      sent_at: null,
      step_index: m.step_index ?? a.current_step?.index ?? null,
      flagged: quotes.some((q) => m.text.includes(q)),
    })
  }

  const evScenarioId = a.scenario?.id ?? null
  const evStep = a.current_step
  for (const p of c.predictions) {
    if (p.status !== 'pending') continue
    const meta = predictionMeta.get(predictionKey(c.id, p.created_at, p.text))
    const expectedScenario = meta?.scenarioId ?? c.scenario?.id ?? null
    const expectedStep = meta?.predictedStepIndex ?? null
    if (
      evScenarioId &&
      evStep &&
      expectedScenario === evScenarioId &&
      expectedStep === evStep.index
    ) {
      p.status = 'confirmed'
      p.confirmed_by_evidence_id = ev.id
      p.confirmed_at = ev.created_at
    } else if (
      (evScenarioId && expectedScenario && evScenarioId !== expectedScenario) ||
      (evScenarioId &&
        expectedScenario === evScenarioId &&
        evStep &&
        expectedStep !== null &&
        evStep.index !== expectedStep)
    ) {
      p.status = 'missed'
    }
  }

  if (
    evScenarioId &&
    evStep &&
    evStep.index < evStep.total &&
    a.next_step_prediction &&
    a.next_step_prediction.trim()
  ) {
    const newPred: Prediction = {
      text: a.next_step_prediction.trim(),
      created_at: ev.created_at,
      status: 'pending',
      confirmed_at: null,
      confirmed_by_evidence_id: null,
    }
    predictionMeta.set(predictionKey(c.id, newPred.created_at, newPred.text), {
      scenarioId: evScenarioId,
      predictedStepIndex: evStep.index + 1,
    })
    c.predictions.unshift(newPred)
  }
}

// ---------- Kiểm tra giao dịch ----------

interface TransferState {
  id: string
  created_at: string
  amount: number
  asked: number
  recipient_name: string
  recipient_account: string
  status: TransferStatus
  risk_level: RiskLevel | null
  scenario: ScenarioRef | null
  case_id: string | null
  outcome: TransferOutcome | null
  scheduled_at: string | null
  done: boolean
}
const transfers = new Map<string, TransferState>()
const caseTransferAccounts = new Map<string, string[]>()

function toHistoryItem(t: TransferState): TransferHistoryItem {
  return {
    id: t.id,
    created_at: t.created_at,
    amount: t.amount,
    recipient_name: t.recipient_name,
    recipient_account: maskAccount(t.recipient_account),
    status: t.status,
    risk_level: t.risk_level,
    scenario: t.scenario,
    case_id: t.case_id,
    outcome: t.outcome,
    scheduled_at: t.scheduled_at,
  }
}

/** Chuyển chậm: tiền chờ 15 phút rồi mới đi, giống DELAYED_TRANSFER_SECONDS ở BE */
const DELAYED_TRANSFER_MS = 15 * 60 * 1000

/** Giao dịch chuyển chậm đã qua giờ hẹn thì coi như tiền đã đi */
function settleIfDue(t: TransferState) {
  if (t.outcome === 'scheduled' && t.scheduled_at && Date.parse(t.scheduled_at) <= Date.now()) {
    t.outcome = 'sent'
  }
}

function question(id: string, n: number): TransferStepResponse {
  return {
    transfer_id: id,
    status: 'question',
    question_number: n + 1,
    question: QUESTIONS[n].question,
    suggested_answers: [...QUESTIONS[n].suggested_answers],
  }
}

// ---------- Chia sẻ ----------

const shares = new Map<string, { case_id: string; expires_at: string }>([
  ['demo-share-cong-an', { case_id: casePolice.id, expires_at: '2026-12-31T23:59:00+07:00' }],
  ['demo-share-het-han', { case_id: casePolice.id, expires_at: '2026-11-01T00:00:00+07:00' }],
])

function shareUrl(token: string): string {
  return `${window.location.origin}/share/${token}`
}

// ---------- Đội vận hành ----------

function normalizeAccount(a: string): string {
  const cleaned = a.replace(/\([^)]*\)/g, '')
  const norm = cleaned.replace(/[^0-9a-zA-Z]+/g, '').toLowerCase()
  return norm.length >= 4 && /\d/.test(norm) ? norm : ''
}

function normalizePhone(p: string): string {
  let digits = p.replace(/\D/g, '')
  if (digits.startsWith('0084') && digits.length >= 13) digits = `0${digits.slice(4)}`
  else if (digits.startsWith('840') && (digits.length === 12 || digits.length === 13))
    digits = digits.slice(2)
  else if (digits.startsWith('84') && (digits.length === 11 || digits.length === 12))
    digits = `0${digits.slice(2)}`
  return digits.startsWith('0') && digits.length >= 9 && digits.length <= 11 ? digits : ''
}

function normalizeDomain(u: string): string {
  const raw = u.trim()
  if (!raw) return ''
  try {
    const url = new URL(raw.includes('://') ? raw : `http://${raw}`)
    let host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (host.startsWith('www.') && host.slice(4).includes('.')) host = host.slice(4)
    return host.includes('.') ? host : ''
  } catch {
    return ''
  }
}

function caseEntitySets(c: Case): { accounts: string[]; phones: string[]; domains: string[] } {
  const e = c.analysis?.entities
  const accRaw = [...(e?.accounts ?? []), ...(caseTransferAccounts.get(c.id) ?? [])]
  const accounts = [...new Set(accRaw.map(normalizeAccount).filter(Boolean))]
  const phones = [...new Set((e?.phones ?? []).map(normalizePhone).filter(Boolean))]
  const domains = [...new Set((e?.links ?? []).map(normalizeDomain).filter(Boolean))]
  return { accounts, phones, domains }
}

function countSeenInCasesForAccount(account: string, excludeCaseId: string | null): number {
  const target = normalizeAccount(account)
  if (!target) return 0
  let count = 0
  for (const c of cases.values()) {
    if (c.id === excludeCaseId || c.risk_level === 'safe') continue
    if (caseEntitySets(c).accounts.includes(target)) count += 1
  }
  return count
}

function maskAccount(a: string): string {
  const digits = a.replace(/\D/g, '')
  return digits.length >= 4 ? `******${digits.slice(-4)}` : '******'
}

function maskPhone(p: string): string {
  const d = normalizePhone(p) || p.replace(/\D/g, '')
  return d.length >= 7 ? `${d.slice(0, 4)} *** ${d.slice(-3)}` : '***'
}

const extraOps: OpsCase[] = [
  {
    id: 'ops-mau-1',
    created_at: '2026-11-21T14:02:00+07:00',
    updated_at: '2026-11-21T15:30:00+07:00',
    channel: 'call',
    risk_level: 'danger',
    scenario: { id: 'gia-danh-ngan-hang', name: 'Giả nhân viên ngân hàng', confidence: 0.88 },
    current_step: { index: 3, total: 4, name: 'Xin mã OTP' },
    evidence_count: 3,
    masked_accounts: [],
    masked_phones: ['0900 *** 007'],
    link_domains: ['nganhang-hotro.example'],
    max_amount: null,
    reported: false,
    is_demo: true,
    seen_in_cases: 1,
  },
]

const clusterReviews = new Map<string, ClusterReviewStatus>()
const VALID_REVIEW_STATUSES = new Set<ClusterReviewStatus>([
  'unreviewed',
  'confirmed_scam',
  'false_positive',
])

function mockClusterId(caseIds: string[]): string {
  const key = [...caseIds].sort().join('|')
  let h = 0
  for (let i = 0; i < key.length; i += 1) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0
  }
  return `cum-mock-${h.toString(16).padStart(8, '0')}`
}

function buildMockOpsState(): { allCases: OpsCase[]; clusters: OpsCluster[] } {
  const riskyCases = [...cases.values()].filter((c) => c.risk_level !== 'safe')
  const entityCounts = new Map<string, number>()
  for (const c of riskyCases) {
    const ents = caseEntitySets(c)
    for (const a of ents.accounts) entityCounts.set(`a:${a}`, (entityCounts.get(`a:${a}`) ?? 0) + 1)
    for (const p of ents.phones) entityCounts.set(`p:${p}`, (entityCounts.get(`p:${p}`) ?? 0) + 1)
    for (const d of ents.domains) entityCounts.set(`d:${d}`, (entityCounts.get(`d:${d}`) ?? 0) + 1)
  }

  const fromCases: OpsCase[] = riskyCases.map((c) => {
    const e = c.analysis?.entities
    const amounts = e?.amounts ?? []
    const ents = caseEntitySets(c)
    let maxSeen = 0
    for (const a of ents.accounts) maxSeen = Math.max(maxSeen, entityCounts.get(`a:${a}`) ?? 0)
    for (const p of ents.phones) maxSeen = Math.max(maxSeen, entityCounts.get(`p:${p}`) ?? 0)
    for (const d of ents.domains) maxSeen = Math.max(maxSeen, entityCounts.get(`d:${d}`) ?? 0)

    return {
      id: c.id,
      created_at: c.created_at,
      updated_at: c.updated_at,
      channel: c.channel,
      risk_level: c.risk_level,
      scenario: c.scenario,
      current_step: c.current_step,
      evidence_count: c.evidence.length,
      masked_accounts: [...new Set(ents.accounts.map(maskAccount))],
      masked_phones: [...new Set(ents.phones.map(maskPhone))],
      link_domains: ents.domains,
      max_amount: amounts.length ? Math.max(...amounts) : null,
      reported: false,
      seen_in_cases: maxSeen,
      is_demo: c.is_demo,
      cluster_id: null,
    }
  })

  const allCases: OpsCase[] = [
    ...fromCases,
    ...extraOps.map((x) => ({ ...x, cluster_id: null })),
  ].sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id))

  const parent = new Map<string, string>(allCases.map((c) => [c.id, c.id]))
  const find = (x: string): string => {
    let cur = x
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur) ?? cur
    }
    return cur
  }
  const firstOwner = new Map<string, string>()
  for (const c of allCases) {
    const keys = [
      ...c.masked_accounts.map((v) => `a:${v}`),
      ...c.masked_phones.map((v) => `p:${v}`),
      ...c.link_domains.map((v) => `d:${v}`),
    ]
    for (const key of keys) {
      const owner = firstOwner.get(key)
      if (!owner) {
        firstOwner.set(key, c.id)
      } else {
        const ra = find(owner)
        const rb = find(c.id)
        if (ra !== rb) parent.set(rb, ra)
      }
    }
  }

  const groups = new Map<string, OpsCase[]>()
  for (const c of allCases) {
    const root = find(c.id)
    const list = groups.get(root) ?? []
    list.push(c)
    groups.set(root, list)
  }

  const clusters: OpsCluster[] = []
  const byCaseId = new Map<string, string>()
  for (const members of groups.values()) {
    if (members.length < 2) continue
    const id = mockClusterId(members.map((m) => m.id))
    for (const m of members) byCaseId.set(m.id, id)

    const countKeys = (pick: (m: OpsCase) => string[]): string[] => {
      const seen = new Map<string, number>()
      for (const m of members) {
        for (const v of new Set(pick(m))) {
          seen.set(v, (seen.get(v) ?? 0) + 1)
        }
      }
      return [...seen.entries()].filter(([, n]) => n >= 2).map(([v]) => v)
    }

    const scenariosMap = new Map<string, ScenarioCount>()
    for (const m of members) {
      const sid = m.scenario?.id ?? null
      const key = sid ?? '__unknown__'
      const bucket = scenariosMap.get(key) ?? {
        id: sid,
        name: m.scenario?.name ?? 'Chưa nhận ra kịch bản',
        count: 0,
        furthest_step: null,
      }
      bucket.count += 1
      if (
        m.current_step &&
        (!bucket.furthest_step || m.current_step.index > bucket.furthest_step.index)
      ) {
        bucket.furthest_step = m.current_step
      }
      scenariosMap.set(key, bucket)
    }
    const scenarios = [...scenariosMap.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    )

    const amounts = members.map((m) => m.max_amount).filter((v): v is number => v !== null)
    const isDemo = members.every((m) => Boolean(m.is_demo))
    const riskLevel = members.reduce<RiskLevel>(
      (acc, m) => (RISK_ORDER.indexOf(m.risk_level) > RISK_ORDER.indexOf(acc) ? m.risk_level : acc),
      'safe',
    )
    clusters.push({
      id,
      case_ids: members.map((m) => m.id),
      case_count: members.length,
      risk_level: riskLevel,
      scenarios,
      shared_accounts: countKeys((m) => m.masked_accounts),
      shared_phones: countKeys((m) => m.masked_phones),
      shared_domains: countKeys((m) => m.link_domains),
      total_amount: amounts.length ? amounts.reduce((a, b) => a + b, 0) : null,
      reported_count: members.filter((m) => m.reported).length,
      first_seen_at: members.reduce(
        (min, m) => (m.created_at < min ? m.created_at : min),
        members[0].created_at,
      ),
      last_seen_at: members.reduce(
        (max, m) => (m.updated_at > max ? m.updated_at : max),
        members[0].updated_at,
      ),
      is_demo: isDemo,
      review_status: isDemo ? 'unreviewed' : (clusterReviews.get(id) ?? 'unreviewed'),
    })
  }

  for (const c of allCases) {
    c.cluster_id = byCaseId.get(c.id) ?? null
  }
  clusters.sort(
    (a, b) => b.case_count - a.case_count || b.last_seen_at.localeCompare(a.last_seen_at),
  )
  return { allCases, clusters }
}

// ---------- API giả ----------

export const mockApi: Api = {
  async createCase(body) {
    await delay()
    if (!body.title.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Bạn đặt tên cho hồ sơ giúp mình nhé.', 422)
    }
    const now = nowVn()
    const c: Case = {
      id: newId('case'),
      title: body.title.trim(),
      channel: body.channel,
      created_at: now,
      updated_at: now,
      risk_level: 'safe',
      scenario: null,
      current_step: null,
      is_demo: false,
      evidence: [],
      analysis: null,
      timeline: [],
      predictions: [],
    }
    cases.set(c.id, c)
    return clone(c)
  },

  async listCases() {
    await delay()
    const items = [...cases.values()]
      .map(toSummary)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    return { items }
  },

  async getCase(id) {
    await delay()
    return clone(findCase(id))
  },

  async deleteCase(id) {
    await delay()
    const c = findCase(id)
    if (c.is_demo) {
      throw new ApiError('VALIDATION_ERROR', 'Đây là hồ sơ mẫu nên không xóa được.', 422)
    }
    cases.delete(id)
    for (const [token, s] of shares.entries()) {
      if (s.case_id === id) shares.delete(token)
    }
    for (const t of transfers.values()) {
      if (t.case_id === id) t.case_id = null
    }
  },

  async addEvidence(caseId, input, signal) {
    const c = findCase(caseId)
    if (input.kind === 'image') {
      await validateMockImage(input.file)
    } else if (!input.content.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Bạn chưa nhập nội dung.', 422)
    }
    const slowMs = slowDelayMs(8000)
    if (slowMs !== null) {
      await delay(slowMs, signal)
    } else {
      await delay(undefined, signal)
      await delay(undefined, signal) // AI chạy lâu hơn các API khác
    }

    const a = fakeAnalyze(input)
    const ev: Evidence = {
      id: newId('ev'),
      kind: input.kind,
      created_at: nowVn(),
      preview:
        input.kind === 'image'
          ? input.store_image
            ? '/mock/chat-cong-an.svg'
            : null
          : input.content.trim().slice(0, 120),
      image_stored: input.kind === 'image' && input.store_image,
      analysis: a,
    }
    mergeIntoCase(c, ev)
    return { evidence: clone(ev), case: clone(c) }
  },

  async checkTransfer(body) {
    await delay(slowDelayMs(6000) ?? undefined)
    if (!Number.isInteger(body.amount) || body.amount <= 0) {
      throw new ApiError('VALIDATION_ERROR', 'Số tiền chưa đúng. Bạn nhập lại giúp mình nhé.', 422)
    }
    const id = newId('tr')
    let resolvedCaseId = body.case_id ?? null
    if (resolvedCaseId) {
      findCase(resolvedCaseId)
    } else {
      const targetDigits = body.recipient_account.replace(/\D/g, '')
      if (targetDigits.length >= 6) {
        const matched = [...cases.values()].find(
          (c) =>
            !c.is_demo &&
            (c.analysis?.entities.accounts ?? []).some(
              (acc) => acc.replace(/\D/g, '') === targetDigits,
            ),
        )
        if (matched) resolvedCaseId = matched.id
      }
    }
    const seenBefore = countSeenInCasesForAccount(body.recipient_account, resolvedCaseId)
    const now = nowVn()
    if (body.amount < RISKY_AMOUNT && !resolvedCaseId && seenBefore === 0) {
      transfers.set(id, {
        id,
        created_at: now,
        amount: body.amount,
        asked: 0,
        recipient_name: body.recipient_name,
        recipient_account: body.recipient_account,
        status: 'pass',
        risk_level: null,
        scenario: null,
        case_id: null,
        outcome: null,
        scheduled_at: null,
        done: true,
      })
      return { transfer_id: id, status: 'pass' }
    }
    transfers.set(id, {
      id,
      created_at: now,
      amount: body.amount,
      asked: 1,
      recipient_name: body.recipient_name,
      recipient_account: body.recipient_account,
      status: 'asking',
      risk_level: null,
      scenario: null,
      case_id: resolvedCaseId,
      outcome: null,
      scheduled_at: null,
      done: false,
    })
    return question(id, 0)
  },

  async answerTransfer(id, body) {
    await delay(slowDelayMs(6000) ?? undefined)
    const t = transfers.get(id)
    if (!t) throw new ApiError('TRANSFER_NOT_FOUND', 'Không tìm thấy giao dịch này.', 404)
    if (t.done) {
      throw new ApiError('TRANSFER_FINISHED', 'Giao dịch này đã có kết luận rồi.', 409)
    }
    if (!body.answer.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Bạn chọn hoặc gõ câu trả lời nhé.', 422)
    }

    if (t.asked === 1 && body.answer.trim() === SAFE_FIRST_ANSWER) {
      t.done = true
      const seenInCases = countSeenInCasesForAccount(t.recipient_account, t.case_id)
      const riskLevel: RiskLevel = seenInCases >= 1 ? 'check' : 'safe'
      t.status = 'verdict'
      t.risk_level = riskLevel
      t.scenario = null
      return {
        transfer_id: id,
        status: 'verdict',
        verdict: {
          risk_level: riskLevel,
          scenario: null,
          explanation:
            'Bạn đã gọi điện xác nhận với người nhận. Chưa thấy dấu hiệu lừa đảo, bạn có thể tiếp tục.',
          request_screenshot: false,
          case_id: t.case_id,
          fallback: false,
          seen_in_cases: seenInCases,
        },
      }
    }

    if (t.asked < QUESTIONS.length) {
      t.asked += 1
      return question(id, t.asked - 1)
    }

    t.done = true
    const seenInCases = countSeenInCasesForAccount(t.recipient_account, t.case_id)
    const priorCase = t.case_id ? cases.get(t.case_id) : undefined
    if (!t.case_id) {
      const now = nowVn()
      const c: Case = {
        id: newId('case'),
        title: `Chuyển tiền cho ${t.recipient_name}`,
        channel: 'other',
        created_at: now,
        updated_at: now,
        risk_level: 'danger',
        scenario: policeScenario(0.64),
        current_step: { index: 5, total: POLICE_STEPS.length, name: POLICE_STEPS[4] },
        is_demo: false,
        evidence: [],
        analysis: null,
        timeline: [],
        predictions: [],
      }
      cases.set(c.id, c)
      t.case_id = c.id
    }
    const accList = caseTransferAccounts.get(t.case_id) ?? []
    accList.push(t.recipient_account)
    caseTransferAccounts.set(t.case_id, accList)

    const scenario = policeScenario(0.64)
    t.status = 'verdict'
    t.risk_level = 'danger'
    t.scenario = scenario

    const recall = buildMockRecallPrediction(priorCase)
    return {
      transfer_id: id,
      status: 'verdict',
      verdict: {
        risk_level: 'danger',
        scenario,
        explanation:
          recall +
          'Bạn chỉ quen người nhận qua mạng và đang bị giục chuyển gấp, dặn giữ bí mật. Đây là dấu hiệu hay gặp của lừa đảo giả danh. Bạn nên dừng lại, gọi cho người thân trước khi quyết định.',
        request_screenshot: true,
        case_id: t.case_id,
        fallback: false,
        seen_in_cases: seenInCases,
      },
    }
  },

  async listTransfers(params = {}) {
    await delay()
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100)
    const sorted = [...transfers.values()].sort(
      (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
    )
    let start = 0
    if (params.cursor) {
      const idx = sorted.findIndex((item) => item.id === params.cursor)
      start = idx >= 0 ? idx + 1 : 0
    }
    const page = sorted.slice(start, start + limit)
    page.forEach(settleIfDue)
    const hasMore = start + limit < sorted.length
    return {
      items: clone(page.map(toHistoryItem)),
      next_cursor: hasMore && page.length > 0 ? page[page.length - 1].id : null,
    }
  },

  async recordTransferOutcome(id, body) {
    await delay()
    const t = transfers.get(id)
    if (!t) throw new ApiError('TRANSFER_NOT_FOUND', 'Không tìm thấy giao dịch này.', 404)
    if (!['sent', 'cancelled', 'scheduled'].includes(body.outcome)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        "Quyết định giao dịch chưa hợp lệ. Chỉ nhận 'sent', 'cancelled' hoặc 'scheduled'.",
        422,
      )
    }
    settleIfDue(t)
    if (t.scheduled_at && t.outcome === 'sent' && body.outcome !== 'sent') {
      throw new ApiError(
        'TRANSFER_ALREADY_SENT',
        'Đã hết giờ chờ, tiền đã chuyển đi nên không hủy được nữa.',
        409,
      )
    }
    if (body.outcome === 'scheduled' && t.outcome !== 'scheduled') {
      t.scheduled_at = new Date(Date.now() + DELAYED_TRANSFER_MS).toISOString()
    } else if (body.outcome === 'sent' && t.outcome === 'scheduled') {
      t.scheduled_at = new Date().toISOString()
    }
    t.outcome = body.outcome
    return clone(toHistoryItem(t))
  },

  async createReport(caseId, body = {}, signal) {
    await delay(slowDelayMs(8000) ?? undefined, signal)
    const c = findCase(caseId)
    if (c.evidence.length === 0 && !c.scenario) {
      throw new ApiError(
        'CASE_EMPTY',
        'Hồ sơ chưa có bằng chứng nào. Bạn thêm ảnh chụp tin nhắn trước nhé.',
        422,
      )
    }
    return buildReport(c, body.lost_amount)
  },

  async createShare(caseId) {
    await delay()
    findCase(caseId)
    const token = newId('share')
    const expires_at = addDays(nowVn(), 7)
    shares.set(token, { case_id: caseId, expires_at })
    return { token, url: shareUrl(token), expires_at }
  },

  async getShare(token) {
    await delay()
    const s = shares.get(token)
    if (!s) throw new ApiError('SHARE_NOT_FOUND', 'Link này không đúng hoặc đã bị xóa.', 404)
    if (new Date(s.expires_at).getTime() < Date.now()) {
      throw new ApiError('SHARE_EXPIRED', 'Link này đã hết hạn sau 7 ngày.', 410)
    }
    const c = findCase(s.case_id)
    const summary: ShareSummary = {
      title: c.title,
      created_at: c.created_at,
      expires_at: s.expires_at,
      risk_level: c.risk_level,
      scenario: c.scenario,
      current_step: c.current_step,
      flagged_sentences: c.analysis?.flagged_sentences ?? [],
      advice: c.analysis?.advice ?? [],
      is_demo: c.is_demo,
    }
    return clone(summary)
  },

  async listOpsCases(params = {}) {
    await delay()
    const limit = Math.min(Math.max(params.limit ?? 30, 1), 100)
    const { allCases } = buildMockOpsState()
    let start = 0
    if (params.cursor) {
      const idx = allCases.findIndex((item) => item.id === params.cursor)
      start = idx >= 0 ? idx + 1 : 0
    }
    const page = allCases.slice(start, start + limit)
    const hasMore = start + limit < allCases.length
    return {
      items: clone(page),
      next_cursor: hasMore && page.length > 0 ? page[page.length - 1].id : null,
    }
  },

  async listOpsClusters() {
    await delay()
    const { clusters } = buildMockOpsState()
    return { items: clone(clusters) }
  },

  async reviewOpsCluster(clusterId, body) {
    await delay()
    if (!VALID_REVIEW_STATUSES.has(body.status)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        "Trạng thái xác minh chưa hợp lệ. Chỉ nhận 'unreviewed', 'confirmed_scam' hoặc 'false_positive'.",
        422,
      )
    }
    const { clusters } = buildMockOpsState()
    const target = clusters.find((cl) => cl.id === clusterId)
    if (!target) {
      throw new ApiError('CLUSTER_NOT_FOUND', 'Không tìm thấy cụm hồ sơ này.', 404)
    }
    if (target.is_demo) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Đây là cụm mẫu nên không thay đổi trạng thái xác minh được.',
        422,
      )
    }
    clusterReviews.set(clusterId, body.status)
    return clone({ ...target, review_status: body.status })
  },

  async getOpsMetrics(): Promise<OpsMetricsResponse> {
    await delay()
    const realCasesCount = [...cases.values()].filter((c) => !c.is_demo).length
    const delayedCancelledCount = [...transfers.values()].filter(
      (t) => t.outcome === 'cancelled' && t.scheduled_at !== null,
    ).length
    return {
      started_at: '2026-11-30T21:00:00+07:00',
      total_ai_calls: 18,
      error_or_timeout_rate: 0.0556,
      fallback_rate: 0.1111,
      latency_p50_seconds: 1.85,
      latency_p95_seconds: 6.4,
      latency_sample_count: 18,
      real_cases_count: realCasesCount,
      delayed_transfers_cancelled_count: delayedCancelledCount,
      by_checkpoint: {
        cp1: {
          total_calls: 8,
          ok_calls: 7,
          timeout_calls: 1,
          error_calls: 0,
          fallback_calls: 1,
          mock_calls: 0,
        },
        cp2: {
          total_calls: 7,
          ok_calls: 7,
          timeout_calls: 0,
          error_calls: 0,
          fallback_calls: 0,
          mock_calls: 0,
        },
        cp3: {
          total_calls: 3,
          ok_calls: 2,
          timeout_calls: 0,
          error_calls: 1,
          fallback_calls: 1,
          mock_calls: 0,
        },
      },
    }
  },

  async listScenarios() {
    await delay()
    return { items: clone(MOCK_SCENARIOS) }
  },

  async lookup(q) {
    await delay()
    return clone(buildMockLookup(q, cases.values(), caseTransferAccounts))
  },
}
