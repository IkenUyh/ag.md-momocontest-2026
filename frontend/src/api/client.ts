import type {
  AddEvidenceInput,
  AddEvidenceResponse,
  ApiErrorBody,
  Case,
  ClusterReviewRequest,
  CreateCaseRequest,
  ErrorCode,
  ListCasesResponse,
  ListTransfersResponse,
  LookupResponse,
  OpsCasesResponse,
  OpsCluster,
  OpsClustersResponse,
  OpsMetricsResponse,
  Report,
  ReportRequest,
  ScenariosResponse,
  ShareLink,
  ShareSummary,
  TransferAnswerRequest,
  TransferCheckRequest,
  TransferHistoryItem,
  TransferOutcomeRequest,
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
  FILE_TOO_LARGE: 'Ảnh lớn quá 10 MB. Bạn chụp lại hoặc cắt bớt ảnh nhé.',
  UNSUPPORTED_FILE: 'Mình chỉ đọc được ảnh JPG, PNG hoặc WebP.',
  IMAGE_UNREADABLE: 'Ảnh này mình không đọc được. Bạn chụp lại màn hình đoạn chat rồi gửi nhé.',
  RATE_LIMITED: 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.',
  AI_UNAVAILABLE: 'Trợ lý AI đang bận. Bạn thử lại sau ít phút nhé.',
  AI_TIMEOUT: 'Phân tích lâu hơn dự kiến. Bạn thử gửi lại nhé.',
}

/*
  Khi lỗi không đến từ BE mà từ nginx hoặc CloudFront (body HTML), đoán mã theo HTTP status
  để người dùng vẫn đọc được lời nhắn đúng việc. Mã lạ thì dùng câu của INTERNAL_ERROR.
*/
const STATUS_FALLBACK: Record<number, ErrorCode> = {
  413: 'FILE_TOO_LARGE',
  429: 'RATE_LIMITED',
  502: 'AI_UNAVAILABLE',
  503: 'AI_UNAVAILABLE',
  504: 'AI_TIMEOUT',
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false
  const err = (value as { error: unknown }).error
  if (typeof err !== 'object' || err === null) return false
  const { code, message } = err as { code: unknown; message: unknown }
  return typeof code === 'string' && typeof message === 'string' && message.trim() !== ''
}

/** Lời nhắn tiếng Việt cho mọi lỗi, kể cả lỗi không phải ApiError (lỗi lập trình, lỗi trình duyệt). */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message
  return FALLBACK_MESSAGES.INTERNAL_ERROR!
}

/** Lỗi do dữ liệu người dùng gửi lên sai, gửi lại y nguyên cũng không khác. */
export function isClientError(e: unknown): boolean {
  return e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429
}

/** Lỗi do file ảnh không hợp lệ, hỏng hoặc quá nhỏ, cần chọn ảnh khác thay vì thử lại. */
export function isImageError(e: unknown): boolean {
  return (
    e instanceof ApiError &&
    (e.code === 'IMAGE_UNREADABLE' || e.code === 'UNSUPPORTED_FILE' || e.code === 'FILE_TOO_LARGE')
  )
}

// ---------- Đường dẫn do BE trả ----------

/**
  BE trả URL ảnh đã lưu dạng `/api/uploads/...`, tương đối với máy chủ API.
  Trên AWS, FE và API cùng tên miền nên dùng thẳng được. Khi chạy cục bộ, API ở cổng khác,
  nên ghép thêm VITE_API_BASE_URL. Đường dẫn khác (ảnh mẫu `/mock/...` của FE) giữ nguyên.
*/
export function apiAssetUrl(path: string): string {
  return path.startsWith('/api/') ? `${BASE_URL}${path}` : path
}

/** `url` của link chia sẻ có thể là đường dẫn tương đối khi BE chưa đặt FRONTEND_URL. */
export function absoluteShareUrl(url: string, token: string): string {
  try {
    return new URL(url || `/share/${token}`, window.location.origin).href
  } catch {
    return `${window.location.origin}/share/${token}`
  }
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
  method?: 'GET' | 'POST' | 'DELETE'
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
    const code = STATUS_FALLBACK[res.status] ?? 'INTERNAL_ERROR'
    throw new ApiError(code, FALLBACK_MESSAGES[code]!, res.status)
  }
  return data as T
}

// ---------- Các hàm gọi API thật ----------

const http = {
  createCase: (body: CreateCaseRequest) => request<Case>('/api/cases', { json: body }),

  listCases: () => request<ListCasesResponse>('/api/cases'),

  getCase: (id: string) => request<Case>(`/api/cases/${encodeURIComponent(id)}`),

  deleteCase: (id: string) =>
    request<void>(`/api/cases/${encodeURIComponent(id)}`, { method: 'DELETE' }),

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
    request<TransferStepResponse>('/api/transfers/check', {
      json: body,
      timeoutMs: EVIDENCE_TIMEOUT_MS,
    }),

  answerTransfer: (transferId: string, body: TransferAnswerRequest) =>
    request<TransferStepResponse>(`/api/transfers/${encodeURIComponent(transferId)}/answer`, {
      json: body,
      timeoutMs: EVIDENCE_TIMEOUT_MS,
    }),

  listTransfers: (params: { limit?: number; cursor?: string } = {}) => {
    const qs = new URLSearchParams()
    if (params.limit !== undefined) qs.set('limit', String(params.limit))
    if (params.cursor) qs.set('cursor', params.cursor)
    const query = qs.toString()
    return request<ListTransfersResponse>(`/api/transfers${query ? `?${query}` : ''}`)
  },

  recordTransferOutcome: (transferId: string, body: TransferOutcomeRequest) =>
    request<TransferHistoryItem>(`/api/transfers/${encodeURIComponent(transferId)}/outcome`, {
      json: body,
    }),

  createReport: (caseId: string, body: ReportRequest = {}, signal?: AbortSignal) =>
    request<Report>(`/api/cases/${encodeURIComponent(caseId)}/report`, {
      json: body,
      timeoutMs: EVIDENCE_TIMEOUT_MS,
      signal,
    }),

  createShare: async (caseId: string) => {
    const link = await request<ShareLink>(`/api/cases/${encodeURIComponent(caseId)}/share`, {
      method: 'POST',
    })
    return { ...link, url: absoluteShareUrl(link.url, link.token) }
  },

  getShare: (token: string) => request<ShareSummary>(`/api/share/${encodeURIComponent(token)}`),

  listOpsCases: (params: { limit?: number; cursor?: string } = {}) => {
    const qs = new URLSearchParams()
    if (params.limit !== undefined) qs.set('limit', String(params.limit))
    if (params.cursor) qs.set('cursor', params.cursor)
    const query = qs.toString()
    return request<OpsCasesResponse>(`/api/ops/cases${query ? `?${query}` : ''}`)
  },

  listOpsClusters: () => request<OpsClustersResponse>('/api/ops/clusters'),

  reviewOpsCluster: (clusterId: string, body: ClusterReviewRequest) =>
    request<OpsCluster>(`/api/ops/clusters/${encodeURIComponent(clusterId)}/review`, {
      json: body,
    }),
  getOpsMetrics: () => request<OpsMetricsResponse>('/api/ops/metrics'),

  listScenarios: () => request<ScenariosResponse>('/api/scenarios'),

  lookup: (q: string) => request<LookupResponse>(`/api/lookup?q=${encodeURIComponent(q)}`),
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
  deleteCase: pick('deleteCase'),
  addEvidence: pick('addEvidence'),
  checkTransfer: pick('checkTransfer'),
  answerTransfer: pick('answerTransfer'),
  listTransfers: pick('listTransfers'),
  recordTransferOutcome: pick('recordTransferOutcome'),
  createReport: pick('createReport'),
  createShare: pick('createShare'),
  getShare: pick('getShare'),
  listOpsCases: pick('listOpsCases'),
  listOpsClusters: pick('listOpsClusters'),
  reviewOpsCluster: pick('reviewOpsCluster'),
  getOpsMetrics: pick('getOpsMetrics'),
  listScenarios: pick('listScenarios'),
  lookup: pick('lookup'),
}
