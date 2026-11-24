import type {
  AddEvidenceInput,
  AddEvidenceResponse,
  ApiErrorBody,
  Case,
  CreateCaseRequest,
  ErrorCode,
  ListCasesResponse,
  OpsCasesResponse,
  Report,
  ReportRequest,
  ShareLink,
  ShareSummary,
  TransferAnswerRequest,
  TransferCheckRequest,
  TransferStepResponse,
} from './types'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

const DEFAULT_TIMEOUT_MS = 20_000
/** Thêm bằng chứng chờ AI phân tích xong mới trả, nên cho lâu hơn */
const EVIDENCE_TIMEOUT_MS = 60_000

// ---------- Lỗi ----------

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly status: number

  constructor(code: ErrorCode, message: string, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

const FALLBACK_MESSAGES: Partial<Record<ErrorCode, string>> = {
  NETWORK_ERROR: 'Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.',
  TIMEOUT: 'Máy chủ phản hồi quá lâu. Bạn thử lại sau ít phút nhé.',
  INTERNAL_ERROR: 'Hệ thống đang gặp sự cố. Bạn thử lại sau ít phút nhé.',
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false
  const err = (value as { error: unknown }).error
  return typeof err === 'object' && err !== null && 'code' in err && 'message' in err
}

// ---------- Mã thiết bị ----------

const DEVICE_ID_KEY = 'device_id'
let memoryDeviceId: string | null = null

function randomUuid(): string {
  // crypto.randomUUID chỉ có trong secure context (https hoặc localhost).
  // Mở bằng IP LAN trên điện thoại thì không có, nên tự dựng UUID v4.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function getDeviceId(): string {
  if (memoryDeviceId) return memoryDeviceId
  try {
    const saved = localStorage.getItem(DEVICE_ID_KEY)
    if (saved) {
      memoryDeviceId = saved
      return saved
    }
  } catch {
    // Trình duyệt chặn localStorage (chế độ riêng tư): dùng mã trong bộ nhớ cho phiên này
  }
  memoryDeviceId = randomUuid()
  try {
    localStorage.setItem(DEVICE_ID_KEY, memoryDeviceId)
  } catch {
    // bỏ qua
  }
  return memoryDeviceId
}

// ---------- Gọi HTTP ----------

interface RequestOptions {
  method?: 'GET' | 'POST'
  json?: unknown
  form?: FormData
  timeoutMs?: number
  signal?: AbortSignal
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Device-Id': getDeviceId(),
    Accept: 'application/json',
  }
  let body: BodyInit | undefined
  if (opts.form) {
    body = opts.form // trình duyệt tự đặt Content-Type multipart kèm boundary
  } else if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.json)
  }

  const timeoutSignal = AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeoutSignal]) : timeoutSignal

  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: opts.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      signal,
    })
  } catch (e) {
    if (timeoutSignal.aborted) throw new ApiError('TIMEOUT', FALLBACK_MESSAGES.TIMEOUT!)
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('NETWORK_ERROR', FALLBACK_MESSAGES.NETWORK_ERROR!)
  }

  let data: unknown = null
  const text = await res.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    if (isApiErrorBody(data)) {
      throw new ApiError(data.error.code, data.error.message, res.status)
    }
    throw new ApiError('INTERNAL_ERROR', FALLBACK_MESSAGES.INTERNAL_ERROR!, res.status)
  }
  return data as T
}

// ---------- Các hàm gọi API thật ----------

const http = {
  createCase: (body: CreateCaseRequest) => request<Case>('/api/cases', { json: body }),

  listCases: () => request<ListCasesResponse>('/api/cases'),

  getCase: (id: string) => request<Case>(`/api/cases/${encodeURIComponent(id)}`),

  addEvidence: (caseId: string, input: AddEvidenceInput, signal?: AbortSignal) => {
    const form = new FormData()
    form.append('kind', input.kind)
    if (input.kind === 'image') {
      form.append('file', input.file)
      form.append('store_image', String(input.store_image))
    } else {
      form.append('content', input.content)
    }
    return request<AddEvidenceResponse>(`/api/cases/${encodeURIComponent(caseId)}/evidence`, {
      form,
      timeoutMs: EVIDENCE_TIMEOUT_MS,
      signal,
    })
  },

  checkTransfer: (body: TransferCheckRequest) =>
    request<TransferStepResponse>('/api/transfers/check', { json: body }),

  answerTransfer: (transferId: string, body: TransferAnswerRequest) =>
    request<TransferStepResponse>(`/api/transfers/${encodeURIComponent(transferId)}/answer`, {
      json: body,
    }),

  createReport: (caseId: string, body: ReportRequest = {}) =>
    request<Report>(`/api/cases/${encodeURIComponent(caseId)}/report`, {
      json: body,
      timeoutMs: EVIDENCE_TIMEOUT_MS,
    }),

  createShare: (caseId: string) =>
    request<ShareLink>(`/api/cases/${encodeURIComponent(caseId)}/share`, {
      method: 'POST',
    }),

  getShare: (token: string) => request<ShareSummary>(`/api/share/${encodeURIComponent(token)}`),

  listOpsCases: () => request<OpsCasesResponse>('/api/ops/cases'),
}

export type Api = typeof http

// Mock được nạp động để không lọt vào bản build thật khi VITE_USE_MOCK khác "true"
let mockApi: Promise<Api> | null = null
function loadMock(): Promise<Api> {
  mockApi ??= import('./mocks').then((m) => m.mockApi)
  return mockApi
}

function pick<K extends keyof Api>(name: K): Api[K] {
  if (!USE_MOCK) return http[name]
  const viaMock = async (...args: unknown[]) => {
    const m = await loadMock()
    return (m[name] as (...a: unknown[]) => Promise<unknown>)(...args)
  }
  return viaMock as unknown as Api[K]
}

export const api: Api = {
  createCase: pick('createCase'),
  listCases: pick('listCases'),
  getCase: pick('getCase'),
  addEvidence: pick('addEvidence'),
  checkTransfer: pick('checkTransfer'),
  answerTransfer: pick('answerTransfer'),
  createReport: pick('createReport'),
  createShare: pick('createShare'),
  getShare: pick('getShare'),
  listOpsCases: pick('listOpsCases'),
}
