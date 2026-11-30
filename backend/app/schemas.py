"""Các model Pydantic v2 khớp docs/api-contract.md và frontend/src/api/types.ts."""

from __future__ import annotations

from typing import Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator

RiskLevel = Literal["safe", "check", "danger"]
Channel = Literal["zalo", "messenger", "sms", "call", "other"]
EvidenceKind = Literal["image", "text", "link", "qr"]
LinkVerdict = Literal["safe", "suspicious", "dangerous", "unknown"]
AnalysisSource = Literal["primary", "fallback"]
PredictionStatus = Literal["pending", "confirmed", "missed"]


class StrictModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Hệ thống & Lỗi ----------


class HealthResponse(StrictModel):
    status: Literal["ok"] = "ok"


class ErrorDetail(StrictModel):
    code: str
    message: str


class ErrorResponse(StrictModel):
    error: ErrorDetail


# ---------- Phân tích của AI ----------


class ScenarioRef(StrictModel):
    id: str
    name: str
    confidence: float = Field(..., ge=0.0, le=1.0)


class StepRef(StrictModel):
    index: int = Field(..., ge=1)
    total: int = Field(..., ge=1)
    name: str


class IsolationAlert(StrictModel):
    """Dấu hiệu kẻ gian cô lập nạn nhân: dặn giữ bí mật, cấm báo người nhà."""

    reason: Literal["step", "message", "answer"]
    # Câu của kẻ gian (message) hoặc của người dùng (answer); None khi chỉ dựa vào bước
    quote: str | None = None
    step: StepRef | None = None


class ChatMessage(StrictModel):
    sender: Literal["me", "other"]
    text: str
    step_index: int | None = None
    sent_at: str | None = None


class Entities(StrictModel):
    amounts: list[int] = Field(default_factory=list)
    accounts: list[str] = Field(default_factory=list)
    links: list[str] = Field(default_factory=list)
    phones: list[str] = Field(default_factory=list)


class FlaggedSentence(StrictModel):
    quote: str
    tactic: str
    explanation: str


class LinkCheck(StrictModel):
    url: str
    verdict: LinkVerdict
    reason: str


class Analysis(StrictModel):
    messages: list[ChatMessage] = Field(default_factory=list)
    entities: Entities = Field(default_factory=Entities)
    scenario: ScenarioRef | None = None
    current_step: StepRef | None = None
    next_step_prediction: str | None = None
    flagged_sentences: list[FlaggedSentence] = Field(default_factory=list)
    risk_level: RiskLevel = "safe"
    advice: list[str] = Field(default_factory=list)
    verification_question: str | None = None
    link_checks: list[LinkCheck] = Field(default_factory=list)
    analysis_source: AnalysisSource = "primary"


# ---------- Hồ sơ nghi vấn (Checkpoint 1) ----------


class Evidence(StrictModel):
    id: str
    kind: EvidenceKind
    created_at: str
    preview: str | None = None
    image_stored: bool = False
    analysis: Analysis


class TimelineItem(StrictModel):
    evidence_id: str
    sender: Literal["me", "other"]
    text: str
    sent_at: str | None = None
    step_index: int | None = None
    flagged: bool = False


class Prediction(StrictModel):
    text: str
    created_at: str
    status: PredictionStatus
    confirmed_at: str | None = None
    confirmed_by_evidence_id: str | None = None


class CaseSummary(StrictModel):
    id: str
    title: str
    channel: Channel
    created_at: str
    updated_at: str
    risk_level: RiskLevel
    scenario: ScenarioRef | None = None
    current_step: StepRef | None = None
    evidence_count: int = 0
    is_demo: bool = False


class Case(StrictModel):
    id: str
    title: str
    channel: Channel
    created_at: str
    updated_at: str
    risk_level: RiskLevel
    scenario: ScenarioRef | None = None
    current_step: StepRef | None = None
    is_demo: bool = False
    evidence: list[Evidence] = Field(default_factory=list)
    analysis: Analysis | None = None
    timeline: list[TimelineItem] = Field(default_factory=list)
    predictions: list[Prediction] = Field(default_factory=list)
    isolation: IsolationAlert | None = None


class CreateCaseRequest(StrictModel):
    title: str
    channel: Channel

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or len(cleaned) > 80:
            raise ValueError("Tiêu đề hồ sơ phải từ 1 đến 80 ký tự.")
        return cleaned


class ListCasesResponse(StrictModel):
    items: list[CaseSummary] = Field(default_factory=list)


class AddEvidenceResponse(StrictModel):
    evidence: Evidence
    case: Case


# ---------- Kiểm tra chuyển tiền (Checkpoint 2) ----------


class TransferCheckRequest(StrictModel):
    amount: int = Field(..., gt=0)
    recipient_name: str
    recipient_account: str
    note: str = ""
    case_id: str | None = None

    @field_validator("recipient_name", "recipient_account")
    @classmethod
    def validate_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống.")
        return cleaned


class TransferAnswerRequest(StrictModel):
    answer: str

    @field_validator("answer")
    @classmethod
    def validate_answer(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or len(cleaned) > 500:
            raise ValueError("Câu trả lời phải từ 1 đến 500 ký tự.")
        return cleaned


class ScenarioCount(StrictModel):
    """Số hồ sơ theo từng kịch bản, kèm bước xa nhất các hồ sơ đó đã tới."""

    id: str | None = None
    name: str
    count: int = Field(..., ge=1)
    furthest_step: StepRef | None = None


class TransferVerdict(StrictModel):
    risk_level: RiskLevel
    scenario: ScenarioRef | None = None
    explanation: str
    request_screenshot: bool = False
    case_id: str | None = None
    fallback: bool = False
    seen_in_cases: int = Field(default=0, ge=0)
    seen_scenarios: list[ScenarioCount] = Field(default_factory=list)
    isolation: IsolationAlert | None = None


class TransferPassResponse(StrictModel):
    transfer_id: str
    status: Literal["pass"] = "pass"


class TransferQuestionResponse(StrictModel):
    transfer_id: str
    status: Literal["question"] = "question"
    question_number: int = Field(..., ge=1, le=3)
    question: str
    suggested_answers: list[str] = Field(..., min_length=2, max_length=4)


class TransferVerdictResponse(StrictModel):
    transfer_id: str
    status: Literal["verdict"] = "verdict"
    verdict: TransferVerdict


TransferStepResponse = Union[
    TransferPassResponse,
    TransferQuestionResponse,
    TransferVerdictResponse,
]

TransferStatus = Literal["pass", "asking", "verdict"]
TransferOutcome = Literal["sent", "cancelled", "scheduled"]


class TransferOutcomeRequest(StrictModel):
    outcome: TransferOutcome


class TransferHistoryItem(StrictModel):
    id: str
    created_at: str
    amount: int
    recipient_name: str
    recipient_account: str
    status: TransferStatus
    risk_level: RiskLevel | None = None
    scenario: ScenarioRef | None = None
    case_id: str | None = None
    outcome: TransferOutcome | None = None
    scheduled_at: str | None = None


class ListTransfersResponse(StrictModel):
    items: list[TransferHistoryItem] = Field(default_factory=list)
    next_cursor: str | None = None


# ---------- Giờ vàng & Chia sẻ & Đội vận hành (Checkpoint 3) ----------


class ReportRequest(StrictModel):
    lost_amount: int | None = Field(default=None, gt=0)
    transferred_at: str | None = None


class GoldenHourStep(StrictModel):
    order: int
    title: str
    detail: str
    contact: str | None = None


class ReportResponse(StrictModel):
    golden_hour_steps: list[GoldenHourStep]
    complaint_text: str
    ops_summary: str
    fallback: bool = False


class ShareLinkResponse(StrictModel):
    token: str
    url: str
    expires_at: str


class ShareSummaryResponse(StrictModel):
    title: str
    created_at: str
    expires_at: str
    risk_level: RiskLevel
    scenario: ScenarioRef | None = None
    current_step: StepRef | None = None
    flagged_sentences: list[FlaggedSentence] = Field(default_factory=list)
    advice: list[str] = Field(default_factory=list)
    is_demo: bool = False


class OpsCase(StrictModel):
    id: str
    created_at: str
    updated_at: str
    channel: Channel
    risk_level: RiskLevel
    scenario: ScenarioRef | None = None
    current_step: StepRef | None = None
    evidence_count: int = 0
    masked_accounts: list[str] = Field(default_factory=list)
    masked_phones: list[str] = Field(default_factory=list)
    link_domains: list[str] = Field(default_factory=list)
    max_amount: int | None = None
    reported: bool = False
    is_demo: bool = False
    seen_in_cases: int = Field(default=0, ge=0)
    cluster_id: str | None = None


class OpsCasesResponse(StrictModel):
    items: list[OpsCase] = Field(default_factory=list)
    next_cursor: str | None = None


ClusterReviewStatus = Literal["unreviewed", "confirmed_scam", "false_positive"]


class ClusterReviewRequest(StrictModel):
    status: ClusterReviewStatus


class OpsCluster(StrictModel):
    """Nhóm hồ sơ nối với nhau qua tài khoản, số điện thoại hoặc tên miền dùng chung."""

    id: str
    case_ids: list[str]
    case_count: int = Field(..., ge=2)
    risk_level: RiskLevel
    scenarios: list[ScenarioCount] = Field(default_factory=list)
    shared_accounts: list[str] = Field(default_factory=list)
    shared_phones: list[str] = Field(default_factory=list)
    shared_domains: list[str] = Field(default_factory=list)
    total_amount: int | None = None
    reported_count: int = 0
    first_seen_at: str
    last_seen_at: str
    is_demo: bool = False
    review_status: ClusterReviewStatus = "unreviewed"


class OpsClustersResponse(StrictModel):
    items: list[OpsCluster] = Field(default_factory=list)


class OpsCheckpointMetrics(StrictModel):
    """Số liệu tổng hợp cho một checkpoint AI."""

    total_calls: int = Field(default=0, ge=0)
    ok_calls: int = Field(default=0, ge=0)
    timeout_calls: int = Field(default=0, ge=0)
    error_calls: int = Field(default=0, ge=0)
    fallback_calls: int = Field(default=0, ge=0)
    mock_calls: int = Field(default=0, ge=0)


class OpsMetricsResponse(StrictModel):
    """Chỉ số vận hành hệ thống AI từ lúc khởi động tiến trình và thống kê từ cơ sở dữ liệu."""

    started_at: str
    total_ai_calls: int = Field(default=0, ge=0)
    error_or_timeout_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    fallback_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    latency_p50_seconds: float | None = Field(default=None, ge=0.0)
    latency_p95_seconds: float | None = Field(default=None, ge=0.0)
    latency_sample_count: int = Field(default=0, ge=0)
    real_cases_count: int = Field(default=0, ge=0)
    delayed_transfers_cancelled_count: int = Field(default=0, ge=0)
    by_checkpoint: dict[Literal["cp1", "cp2", "cp3"], OpsCheckpointMetrics]


# ---------- Thư viện kịch bản lừa đảo ----------


class ScenarioStepInfo(StrictModel):
    index: int = Field(..., ge=1)
    name: str
    signs: list[str] = Field(default_factory=list)


class ScenarioInfo(StrictModel):
    id: str
    name: str
    summary: str
    steps: list[ScenarioStepInfo] = Field(default_factory=list)
    verification_questions: list[str] = Field(default_factory=list)
    advice: list[str] = Field(default_factory=list)


class ScenariosResponse(StrictModel):
    items: list[ScenarioInfo] = Field(default_factory=list)


# ---------- Tra cứu nhanh thực thể ----------

LookupKind = Literal["phone", "account", "link"]
LinkCheckSource = Literal["google_safe_browsing", "local_rules"]


class LookupLinkCheck(StrictModel):
    url: str
    verdict: LinkVerdict
    reason: str
    source: LinkCheckSource
    threat_type: str | None = None


class LookupResponse(StrictModel):
    kind: LookupKind
    normalized: str
    seen_in_cases: int = Field(default=0, ge=0)
    risk_level: RiskLevel = "safe"
    scenarios: list[ScenarioCount] = Field(default_factory=list)
    last_seen_at: str | None = None
    link_check: LookupLinkCheck | None = None

