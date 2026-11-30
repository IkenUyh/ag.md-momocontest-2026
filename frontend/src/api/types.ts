// Kiểu dữ liệu khớp với docs/api-contract.md. Khi hai bên khác nhau, sửa theo file hợp đồng.
// Ngày giờ là chuỗi ISO 8601 có múi giờ +07:00. Số tiền là số nguyên, đơn vị đồng.

export type IsoDateTime = string

/** safe: An toàn, check: Cần kiểm tra, danger: Nguy hiểm */
export type RiskLevel = 'safe' | 'check' | 'danger'

export type Channel = 'zalo' | 'messenger' | 'sms' | 'call' | 'other'

export type EvidenceKind = 'image' | 'text' | 'link' | 'qr'

export type AnalysisSource = 'primary' | 'fallback'

// ---------- Phân tích của AI (chờ Wuang xác nhận) ----------

export interface ScenarioRef {
  id: string
  name: string
  /** 0 đến 1 */
  confidence: number
}

export interface StepRef {
  /** Bắt đầu từ 1 */
  index: number
  total: number
  name: string
}

export interface ChatMessage {
  sender: 'me' | 'other'
  text: string
  /** Bước của kịch bản mà tin nhắn thuộc về, null nếu không rõ. Có thể vắng ở dữ liệu giả cũ. */
  step_index?: number | null
  /** Giờ gửi nếu AI đọc được trên ảnh. Có thể vắng ở dữ liệu giả cũ. */
  sent_at?: IsoDateTime | null
}

export interface Entities {
  amounts: number[]
  accounts: string[]
  links: string[]
  phones: string[]
}

export interface FlaggedSentence {
  quote: string
  tactic: string
  explanation: string
}

export type LinkVerdict = 'safe' | 'suspicious' | 'dangerous' | 'unknown'

export interface LinkCheck {
  url: string
  verdict: LinkVerdict
  reason: string
}

export interface Analysis {
  messages: ChatMessage[]
  entities: Entities
  scenario: ScenarioRef | null
  current_step: StepRef | null
  next_step_prediction: string | null
  flagged_sentences: FlaggedSentence[]
  risk_level: RiskLevel
  advice: string[]
  verification_question: string | null
  link_checks: LinkCheck[]
  analysis_source?: AnalysisSource
}

// ---------- Hồ sơ nghi vấn ----------

export interface Evidence {
  id: string
  kind: EvidenceKind
  created_at: IsoDateTime
  /** Đoạn văn bản ngắn, hoặc URL ảnh khi người dùng đồng ý lưu ảnh. Null khi ảnh không được lưu. */
  preview: string | null
  image_stored: boolean
  analysis: Analysis
}

export interface TimelineItem {
  evidence_id: string
  sender: 'me' | 'other'
  text: string
  /** Thời điểm tin nhắn nếu AI đọc được từ ảnh, nếu không thì null */
  sent_at: IsoDateTime | null
  /** Bước kịch bản mà tin nhắn này thuộc về, null nếu chưa xếp được */
  step_index: number | null
  flagged: boolean
}

export type PredictionStatus = 'pending' | 'confirmed' | 'missed'

export interface Prediction {
  text: string
  created_at: IsoDateTime
  status: PredictionStatus
  confirmed_at: IsoDateTime | null
  confirmed_by_evidence_id: string | null
}

export interface CaseSummary {
  id: string
  title: string
  channel: Channel
  created_at: IsoDateTime
  updated_at: IsoDateTime
  risk_level: RiskLevel
  scenario: ScenarioRef | null
  current_step: StepRef | null
  evidence_count: number
  is_demo: boolean
}

export interface Case extends Omit<CaseSummary, 'evidence_count'> {
  evidence: Evidence[]
  /** Phân tích tổng hợp trên toàn bộ bằng chứng. Null khi hồ sơ chưa có bằng chứng. */
  analysis: Analysis | null
  timeline: TimelineItem[]
  predictions: Prediction[]
  /** Có khi kẻ gian dặn giữ bí mật, cấm báo người nhà */
  isolation?: IsolationAlert | null
}

export interface CreateCaseRequest {
  title: string
  channel: Channel
}

export interface ListCasesResponse {
  items: CaseSummary[]
}

export type AddEvidenceInput =
  | { kind: 'image'; file: File | Blob; store_image: boolean }
  | { kind: 'text'; content: string }
  | { kind: 'link'; content: string }
  | { kind: 'qr'; content: string }

export interface AddEvidenceResponse {
  evidence: Evidence
  case: Case
}

// ---------- Kiểm tra giao dịch ----------

export interface TransferCheckRequest {
  amount: number
  recipient_name: string
  recipient_account: string
  note: string
  case_id?: string
}

export interface TransferAnswerRequest {
  answer: string
}

export interface TransferVerdict {
  risk_level: RiskLevel
  scenario: ScenarioRef | null
  explanation: string
  request_screenshot: boolean
  /** Hồ sơ tự mở khi giao dịch đáng ngờ, có thể null */
  case_id: string | null
  fallback?: boolean
  /** Số hồ sơ nghi vấn khác có cùng số tài khoản nhận, do người dùng báo */
  seen_in_cases: number
  /** Kịch bản của các hồ sơ đó, tổng count bằng seen_in_cases */
  seen_scenarios?: ScenarioCount[]
  /** Có khi kẻ gian dặn giữ bí mật, cấm báo người nhà */
  isolation?: IsolationAlert | null
}

/** Số hồ sơ theo một kịch bản, kèm bước xa nhất các hồ sơ đó đã tới */
export interface ScenarioCount {
  /** null khi hồ sơ chưa nhận ra kịch bản */
  id: string | null
  name: string
  count: number
  furthest_step: StepRef | null
}

/** Dấu hiệu kẻ gian cô lập nạn nhân. Luật cứng ở backend, không phải AI. */
export interface IsolationAlert {
  /** step: hồ sơ tới bước cô lập; message: tin của kẻ gian; answer: câu người dùng trả lời CP2 */
  reason: 'step' | 'message' | 'answer'
  quote: string | null
  step: StepRef | null
}

interface TransferBase {
  transfer_id: string
}

export interface TransferPass extends TransferBase {
  status: 'pass'
}

export interface TransferQuestion extends TransferBase {
  status: 'question'
  question: string
  /** Câu thứ mấy, từ 1 đến 3 */
  question_number: number
  /** 2 đến 4 câu trả lời gợi ý. Người dùng vẫn được gõ tự do. */
  suggested_answers: string[]
}

export interface TransferVerdictResponse extends TransferBase {
  status: 'verdict'
  verdict: TransferVerdict
}

export type TransferStepResponse = TransferPass | TransferQuestion | TransferVerdictResponse

export type TransferStatus = 'pass' | 'asking' | 'verdict'
/** `scheduled`: chuyển chậm, tiền chờ một khoảng rồi mới đi, hủy được trong lúc chờ */
export type TransferOutcome = 'sent' | 'cancelled' | 'scheduled'

export interface TransferOutcomeRequest {
  outcome: TransferOutcome
}

export interface TransferHistoryItem {
  id: string
  created_at: IsoDateTime
  amount: number
  recipient_name: string
  recipient_account: string
  status: TransferStatus
  risk_level: RiskLevel | null
  scenario: ScenarioRef | null
  case_id: string | null
  outcome: TransferOutcome | null
  /** Giờ tiền đi của giao dịch chuyển chậm */
  scheduled_at: IsoDateTime | null
}

export interface ListTransfersResponse {
  items: TransferHistoryItem[]
  next_cursor: string | null
}

// ---------- Giờ vàng ----------

export interface ReportRequest {
  /** Số tiền đã mất, nếu người dùng nhập */
  lost_amount?: number
  /** Thời điểm chuyển tiền, nếu người dùng nhập */
  transferred_at?: IsoDateTime
}

export interface GoldenHourStep {
  order: number
  title: string
  detail: string
  contact?: string
}

export interface Report {
  golden_hour_steps: GoldenHourStep[]
  complaint_text: string
  ops_summary: string
  fallback?: boolean
}

// ---------- Chia sẻ cho người thân ----------

export interface ShareLink {
  token: string
  url: string
  expires_at: IsoDateTime
}

export interface ShareSummary {
  title: string
  created_at: IsoDateTime
  expires_at: IsoDateTime
  risk_level: RiskLevel
  scenario: ScenarioRef | null
  current_step: StepRef | null
  flagged_sentences: FlaggedSentence[]
  advice: string[]
  is_demo?: boolean
}

// ---------- Đội vận hành ----------

export interface OpsCase {
  id: string
  created_at: IsoDateTime
  updated_at: IsoDateTime
  channel: Channel
  risk_level: RiskLevel
  scenario: ScenarioRef | null
  current_step: StepRef | null
  evidence_count: number
  /** Số tài khoản đã che, ví dụ "******0001" */
  masked_accounts: string[]
  /** Số điện thoại đã che, ví dụ "0900 *** 001" */
  masked_phones: string[]
  /** Tên miền của link đáng ngờ, không kèm đường dẫn đầy đủ */
  link_domains: string[]
  /** Số tiền lớn nhất nhắc tới trong hồ sơ, null nếu chưa có */
  max_amount: number | null
  reported: boolean
  is_demo?: boolean
  /** Số hồ sơ nghi vấn tối đa có chung thực thể với hồ sơ này */
  seen_in_cases: number
  /** Cụm đường dây chứa hồ sơ này, null nếu không chung thực thể với hồ sơ nào */
  cluster_id?: string | null
}

export interface OpsCasesResponse {
  items: OpsCase[]
  next_cursor: string | null
}

export type ClusterReviewStatus = 'unreviewed' | 'confirmed_scam' | 'false_positive'

export interface ClusterReviewRequest {
  status: ClusterReviewStatus
}

/** Nhóm hồ sơ nối với nhau qua tài khoản, số điện thoại hoặc tên miền dùng chung */
export interface OpsCluster {
  id: string
  /** Mới cập nhật đứng trước */
  case_ids: string[]
  case_count: number
  risk_level: RiskLevel
  /** Nhiều hồ sơ đứng trước */
  scenarios: ScenarioCount[]
  shared_accounts: string[]
  shared_phones: string[]
  shared_domains: string[]
  /** Tổng số tiền lớn nhất nhắc tới của từng hồ sơ */
  total_amount: number | null
  reported_count: number
  first_seen_at: IsoDateTime
  last_seen_at: IsoDateTime
  is_demo: boolean
  review_status: ClusterReviewStatus
}

export interface OpsClustersResponse {
  items: OpsCluster[]
}

export interface OpsCheckpointMetrics {
  total_calls: number
  ok_calls: number
  timeout_calls: number
  error_calls: number
  fallback_calls: number
  mock_calls: number
}

export interface OpsMetricsResponse {
  started_at: IsoDateTime
  total_ai_calls: number
  error_or_timeout_rate: number
  fallback_rate: number
  latency_p50_seconds: number | null
  latency_p95_seconds: number | null
  latency_sample_count: number
  real_cases_count: number
  delayed_transfers_cancelled_count: number
  by_checkpoint: Record<'cp1' | 'cp2' | 'cp3', OpsCheckpointMetrics>
}

// ---------- Thư viện kịch bản lừa đảo ----------

export interface ScenarioStepInfo {
  index: number
  name: string
  signs: string[]
}

export interface ScenarioInfo {
  id: string
  name: string
  summary: string
  steps: ScenarioStepInfo[]
  verification_questions: string[]
  advice: string[]
}

export interface ScenariosResponse {
  items: ScenarioInfo[]
}

// ---------- Tra cứu nhanh thực thể ----------

export type LookupKind = 'phone' | 'account' | 'link'
export type LinkCheckSource = 'google_safe_browsing' | 'local_rules'

export interface LookupLinkCheck {
  url: string
  verdict: LinkVerdict
  reason: string
  source: LinkCheckSource
  threat_type?: string | null
}

export interface LookupResponse {
  kind: LookupKind
  normalized: string
  seen_in_cases: number
  risk_level: RiskLevel
  scenarios: ScenarioCount[]
  last_seen_at: IsoDateTime | null
  link_check: LookupLinkCheck | null
}

// ---------- Lỗi ----------

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'MISSING_DEVICE_ID'
  | 'CASE_NOT_FOUND'
  | 'CLUSTER_NOT_FOUND'
  | 'TRANSFER_NOT_FOUND'
  | 'TRANSFER_FINISHED'
  | 'TRANSFER_ALREADY_SENT'
  | 'SHARE_NOT_FOUND'
  | 'SHARE_EXPIRED'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FILE'
  | 'IMAGE_UNREADABLE'
  | 'CASE_EMPTY'
  | 'RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'INTERNAL_ERROR'
  // Hai mã dưới do FE tự sinh, BE không trả
  | 'NETWORK_ERROR'
  | 'TIMEOUT'

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string }
}
