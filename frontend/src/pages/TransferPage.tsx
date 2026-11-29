import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ApiError, isClientError } from '../api/client'
import {
  useAnswerTransfer,
  useCase,
  useCheckTransfer,
  transferKeys,
  useRecordTransferOutcome,
} from '../api/queries'
import type {
  TransferCheckRequest,
  TransferOutcome,
  TransferQuestion,
  TransferStepResponse,
  TransferVerdict,
} from '../api/types'
import { AssistantChat, type ChatTurn } from '../components/transfer/AssistantChat'
import { DelayedTransfer } from '../components/transfer/DelayedTransfer'
import { DEMO_TRANSFERS } from '../components/transfer/demoTransfers'
import { TransferForm, type TransferFormInitial } from '../components/transfer/TransferForm'
import { TransferResult } from '../components/transfer/TransferResult'
import { VerdictPanel } from '../components/transfer/VerdictPanel'
import { Button } from '../components/ui/Button'
import { HERO_OVERLAP, HeroChip, HeroText, PageHero } from '../components/layout/PageHero'
import { DemoBanner } from '../components/ui/DemoMark'
import { formatVnd } from '../lib/format'

type Body = Omit<TransferCheckRequest, 'case_id'>

/*
  Hợp đồng API chưa có endpoint bỏ qua câu hỏi. Nút "Bỏ qua" gửi câu này như một câu trả lời,
  lặp lại nếu trợ lý vẫn hỏi tiếp. BE bắt buộc kết luận sau câu thứ 3, nên tối đa 3 lượt.
*/
const SKIP_ANSWER =
  'Tôi muốn bỏ qua các câu hỏi. Bạn kết luận luôn với những thông tin đang có giúp tôi.'
const SKIP_TURN = 'Bỏ qua câu hỏi, xem kết luận luôn'
const MAX_QUESTIONS = 3

/** Câu trả lời đang gửi, để gửi lại khi lỗi */
type Pending = { kind: 'answer'; text: string } | { kind: 'skip' }

type Stage =
  | { step: 'form' }
  | { step: 'checking' }
  | { step: 'asking'; transferId: string; current: TransferQuestion | null }
  | { step: 'verdict'; transferId: string; verdict: TransferVerdict }
  | { step: 'waiting'; transferId: string; verdict: TransferVerdict; scheduledAt: string }
  | {
      step: 'result'
      outcome: 'sent' | 'cancelled'
      caseId: string | null
      passed?: boolean
      /** Người dùng đã chọn chuyển chậm trước đó */
      delayed?: boolean
    }

/*
  Checkpoint 2: chuyển tiền.
  Luật cứng ở BE xét trước. Giao dịch bình thường đi thẳng.
  Giao dịch rủi ro thì trợ lý hỏi tối đa 3 câu rồi kết luận. Người dùng luôn tự quyết.
*/
export default function TransferPage() {
  const [params] = useSearchParams()
  const linkedCaseId = params.get('case') ?? ''
  const linkedCase = useCase(linkedCaseId)
  const demoKey = params.get('demo') ?? ''
  const demo = Object.hasOwn(DEMO_TRANSFERS, demoKey) ? DEMO_TRANSFERS[demoKey] : undefined

  const qrAccount = params.get('account') ?? ''
  const qrBank = params.get('bank') ?? ''
  const qrAmountRaw = Number(params.get('amount') ?? '')
  const qrNote = params.get('note') ?? ''
  const qrName = params.get('name') ?? ''
  const qrInitial: TransferFormInitial | undefined = qrAccount
    ? {
        recipient_account: qrAccount,
        bankBin: qrBank || undefined,
        recipient_name: qrName || undefined,
        amount: Number.isFinite(qrAmountRaw) && qrAmountRaw > 0 ? qrAmountRaw : undefined,
        note: qrNote || undefined,
      }
    : undefined

  const formInitial: TransferFormInitial | undefined = demo
    ? { ...demo.value, bankBin: '970401' }
    : qrInitial
  const formKey =
    demoKey || (qrAccount ? `qr:${qrAccount}:${qrBank}:${qrAmountRaw || ''}` : 'blank')

  const check = useCheckTransfer()
  const answer = useAnswerTransfer()
  const recordOutcome = useRecordTransferOutcome()
  const qc = useQueryClient()
  const [stage, setStage] = useState<Stage>({ step: 'form' })
  const [body, setBody] = useState<Body | null>(null)
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [waitingMode, setWaitingMode] = useState<'question' | 'verdict'>('question')
  const [skipping, setSkipping] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [sampleUsed, setSampleUsed] = useState(false)

  const isDemoTransfer = Boolean(demo) || Boolean(linkedCase.data?.is_demo) || sampleUsed

  async function finishTransfer(
    transferId: string,
    outcome: Exclude<TransferOutcome, 'scheduled'>,
    caseId: string | null,
    passed?: boolean,
  ) {
    try {
      await recordOutcome.mutateAsync({ id: transferId, outcome })
    } catch {
      // Không chặn người dùng xem biên nhận giả lập nếu lưu quyết định gặp lỗi mạng
    } finally {
      setStage({ step: 'result', outcome, caseId, passed })
    }
  }

  /** Chuyển chậm. Phải lưu được giờ hẹn ở máy chủ thì mới hiện đếm ngược, lỗi thì ở lại màn kết luận. */
  async function delayTransfer(transferId: string, verdict: TransferVerdict) {
    try {
      const item = await recordOutcome.mutateAsync({ id: transferId, outcome: 'scheduled' })
      if (item.scheduled_at) {
        setStage({ step: 'waiting', transferId, verdict, scheduledAt: item.scheduled_at })
      }
    } catch {
      // Lỗi hiện ở màn kết luận qua recordOutcome.error
    }
  }

  /** Trong lúc chờ: hủy hoặc chuyển ngay. Lỗi thì ở lại màn chờ để thử lại. */
  async function settleDelayed(
    transferId: string,
    outcome: 'sent' | 'cancelled',
    caseId: string | null,
  ) {
    try {
      await recordOutcome.mutateAsync({ id: transferId, outcome })
      setStage({ step: 'result', outcome, caseId, delayed: true })
    } catch (err) {
      // Hết giờ chờ ngay lúc bấm hủy: tiền đã đi
      if (err instanceof ApiError && err.code === 'TRANSFER_ALREADY_SENT') {
        setStage({ step: 'result', outcome: 'sent', caseId, delayed: true })
      }
    }
  }

  const waitingCase = stage.step === 'waiting' ? stage.verdict.case_id : null
  const handleElapsed = useCallback(() => {
    // Máy chủ tự coi giao dịch là đã chuyển khi qua giờ hẹn, chỉ cần tải lại lịch sử
    void qc.invalidateQueries({ queryKey: transferKeys.all })
    setStage({ step: 'result', outcome: 'sent', caseId: waitingCase, delayed: true })
  }, [qc, waitingCase])

  function handleStep(res: TransferStepResponse, sent: Body) {
    setBody(sent)
    if (res.status === 'pass') {
      void finishTransfer(res.transfer_id, 'sent', linkedCaseId || null, true)
    } else if (res.status === 'question') {
      setTurns((t) => [...t, { from: 'assistant', text: res.question }])
      setStage({ step: 'asking', transferId: res.transfer_id, current: res })
    } else {
      setStage({ step: 'verdict', transferId: res.transfer_id, verdict: res.verdict })
    }
  }

  function start(b: Body) {
    setTurns([])
    setBody(b)
    setWaitingMode('question')
    setStage({ step: 'checking' })
    check.mutate(
      { ...b, case_id: linkedCaseId || undefined },
      {
        onSuccess: (res) => handleStep(res, b),
        onError: () => setStage({ step: 'form' }),
      },
    )
  }

  function reply(text: string) {
    if (stage.step !== 'asking' || !body || answer.isPending) return
    const asked = stage
    setWaitingMode((asked.current?.question_number ?? 0) >= MAX_QUESTIONS ? 'verdict' : 'question')
    setPending({ kind: 'answer', text })
    setTurns((t) => [...t, { from: 'me', text }])
    setStage({ ...asked, current: null })
    answer.mutate(
      { id: asked.transferId, answer: text },
      {
        onSuccess: (res) => {
          setPending(null)
          handleStep(res, body)
        },
        // Lỗi thì bỏ lượt vừa gửi và hiện lại câu hỏi cũ. Chữ tự gõ vẫn còn trong ô nhập.
        onError: () => {
          setTurns((t) => t.slice(0, -1))
          setStage(asked)
        },
      },
    )
  }

  /** Bỏ qua các câu hỏi còn lại, đi thẳng tới kết luận với thông tin hiện có. */
  async function skip() {
    if (stage.step !== 'asking' || !stage.current || !body || answer.isPending) return
    let latest: TransferQuestion = stage.current
    const transferId = stage.transferId
    setWaitingMode('verdict')
    setPending({ kind: 'skip' })
    setSkipping(true)
    setTurns((t) => [...t, { from: 'me', text: SKIP_TURN }])
    setStage({ step: 'asking', transferId, current: null })
    try {
      for (let i = 0; i < MAX_QUESTIONS; i++) {
        const res = await answer.mutateAsync({ id: transferId, answer: SKIP_ANSWER })
        if (res.status !== 'question') {
          setPending(null)
          handleStep(res, body)
          return
        }
        latest = res
      }
      // BE vẫn hỏi sau 3 lượt (không nên xảy ra): hiện câu hỏi cuối để người dùng trả lời
      setPending(null)
      handleStep(latest, body)
    } catch {
      // Hiện câu hỏi mới nhất BE đang chờ, để "Thử lại" gửi đúng lượt
      setTurns((t) => t.slice(0, -1))
      setStage({ step: 'asking', transferId, current: latest })
    } finally {
      setSkipping(false)
    }
  }

  function retryAnswer() {
    if (!pending) return
    if (pending.kind === 'skip') void skip()
    else reply(pending.text)
  }

  function restart() {
    check.reset()
    answer.reset()
    recordOutcome.reset()
    setTurns([])
    setBody(null)
    setPending(null)
    setWaitingMode('question')
    setSampleUsed(false)
    setStage({ step: 'form' })
  }

  const verdictCase = stage.step === 'verdict' ? stage.verdict.case_id : null

  return (
    <div className="flex flex-col pb-4">
      <PageHero label="Chuyển tiền có trợ lý kiểm tra">
        <HeroChip />
        <HeroText>Hỏi vài câu trước khi tiền rời ví.</HeroText>
      </PageHero>

      <div className={`${HERO_OVERLAP} flex flex-col gap-5 px-4`}>
        {isDemoTransfer && (
          <DemoBanner
            message={
              demo?.notice ?? 'Giao dịch mẫu bằng tên và số tài khoản giả, không có tiền thật.'
            }
          />
        )}

        {stage.step !== 'form' && stage.step !== 'result' && body && (
          <div className="flex items-center justify-between gap-3 rounded-[20px] bg-surface p-4 shadow-card">
            <div className="flex min-w-0 flex-col">
              <span className="text-sm text-ink-muted">Chuyển tới</span>
              <span className="truncate font-bold text-brand-900">{body.recipient_name}</span>
              <span className="truncate text-sm text-ink-muted">{body.recipient_account}</span>
            </div>
            <span className="shrink-0 text-xl font-bold text-brand-900 tabular-nums">
              {formatVnd(body.amount)}
            </span>
          </div>
        )}

        {(stage.step === 'form' || stage.step === 'checking') && (
          <div className={stage.step === 'checking' ? 'hidden' : undefined}>
            <TransferForm
              key={formKey}
              busy={check.isPending || recordOutcome.isPending}
              error={check.isError ? check.error : null}
              onRetry={
                check.isError && !isClientError(check.error) && body ? () => start(body) : undefined
              }
              caseTitle={linkedCase.data?.title}
              initial={formInitial}
              onUseSample={() => setSampleUsed(true)}
              onSubmit={start}
            />
          </div>
        )}

        {stage.step === 'checking' && (
          <AssistantChat
            turns={[]}
            current={null}
            busy
            waitingMode="question"
            error={null}
            onAnswer={() => {}}
          />
        )}

        {stage.step === 'asking' && (
          <>
            <AssistantChat
              turns={turns}
              current={stage.current}
              busy={answer.isPending || skipping}
              waitingMode={skipping ? 'verdict' : waitingMode}
              skipping={skipping}
              error={answer.isError ? answer.error : null}
              onRetry={answer.isError && !isClientError(answer.error) ? retryAnswer : undefined}
              onAnswer={reply}
              onSkip={() => void skip()}
            />
            <Button
              variant="ghost"
              block
              disabled={answer.isPending || skipping || recordOutcome.isPending}
              onClick={() =>
                void finishTransfer(stage.transferId, 'cancelled', linkedCaseId || null)
              }
            >
              Hủy giao dịch
            </Button>
          </>
        )}

        {stage.step === 'verdict' && (
          <>
            {turns.length > 0 && (
              <AssistantChat
                turns={turns}
                current={null}
                busy={false}
                error={null}
                onAnswer={() => {}}
              />
            )}
            <VerdictPanel
              verdict={stage.verdict}
              amount={body?.amount ?? 0}
              recipientName={body?.recipient_name ?? ''}
              busy={recordOutcome.isPending}
              error={recordOutcome.isError ? recordOutcome.error : null}
              onCancel={() => void finishTransfer(stage.transferId, 'cancelled', verdictCase)}
              onProceed={() => void finishTransfer(stage.transferId, 'sent', verdictCase)}
              onDelay={() => void delayTransfer(stage.transferId, stage.verdict)}
            />
          </>
        )}

        {stage.step === 'waiting' && body && (
          <DelayedTransfer
            verdict={stage.verdict}
            body={body}
            scheduledAt={stage.scheduledAt}
            busy={recordOutcome.isPending}
            error={recordOutcome.isError ? recordOutcome.error : null}
            onCancel={() => void settleDelayed(stage.transferId, 'cancelled', waitingCase)}
            onSendNow={() => void settleDelayed(stage.transferId, 'sent', waitingCase)}
            onElapsed={handleElapsed}
          />
        )}

        {stage.step === 'result' && body && (
          <TransferResult
            outcome={stage.outcome}
            body={body}
            caseId={stage.caseId}
            passed={stage.passed}
            delayed={stage.delayed}
            onRestart={restart}
          />
        )}
      </div>
    </div>
  )
}
