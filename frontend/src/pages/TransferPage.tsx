import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAnswerTransfer, useCase, useCheckTransfer } from '../api/queries'
import type {
  TransferCheckRequest,
  TransferQuestion,
  TransferStepResponse,
  TransferVerdict,
} from '../api/types'
import { AssistantChat, type ChatTurn } from '../components/transfer/AssistantChat'
import { TransferForm } from '../components/transfer/TransferForm'
import { TransferResult } from '../components/transfer/TransferResult'
import { VerdictPanel } from '../components/transfer/VerdictPanel'
import { Button } from '../components/ui/Button'
import { formatVnd } from '../lib/format'

type Body = Omit<TransferCheckRequest, 'case_id'>

type Stage =
  | { step: 'form' }
  | { step: 'asking'; transferId: string; current: TransferQuestion | null }
  | { step: 'verdict'; verdict: TransferVerdict }
  | { step: 'result'; outcome: 'sent' | 'cancelled'; caseId: string | null; passed?: boolean }

/*
  Checkpoint 2: chuyển tiền.
  Luật cứng ở BE xét trước. Giao dịch bình thường đi thẳng.
  Giao dịch rủi ro thì trợ lý hỏi tối đa 3 câu rồi kết luận. Người dùng luôn tự quyết.
*/
export default function TransferPage() {
  const [params] = useSearchParams()
  const linkedCaseId = params.get('case') ?? ''
  const linkedCase = useCase(linkedCaseId)

  const check = useCheckTransfer()
  const answer = useAnswerTransfer()
  const [stage, setStage] = useState<Stage>({ step: 'form' })
  const [body, setBody] = useState<Body | null>(null)
  const [turns, setTurns] = useState<ChatTurn[]>([])

  function handleStep(res: TransferStepResponse, sent: Body) {
    if (res.status === 'pass') {
      setStage({ step: 'result', outcome: 'sent', caseId: linkedCaseId || null, passed: true })
    } else if (res.status === 'question') {
      setTurns((t) => [...t, { from: 'assistant', text: res.question }])
      setStage({ step: 'asking', transferId: res.transfer_id, current: res })
    } else {
      setStage({ step: 'verdict', verdict: res.verdict })
    }
    setBody(sent)
  }

  function start(b: Body) {
    setTurns([])
    check.mutate(
      { ...b, case_id: linkedCaseId || undefined },
      { onSuccess: (res) => handleStep(res, b) },
    )
  }

  function reply(text: string) {
    if (stage.step !== 'asking' || !body) return
    setTurns((t) => [...t, { from: 'me', text }])
    setStage({ ...stage, current: null })
    answer.mutate(
      { id: stage.transferId, answer: text },
      {
        onSuccess: (res) => handleStep(res, body),
        // Lỗi thì hiện lại câu hỏi cũ để người dùng trả lời lại
        onError: () => setStage(stage),
      },
    )
  }

  function restart() {
    check.reset()
    answer.reset()
    setTurns([])
    setBody(null)
    setStage({ step: 'form' })
  }

  const verdictCase = stage.step === 'verdict' ? stage.verdict.case_id : null

  return (
    <div className="flex flex-col gap-5 px-4 pt-4 pb-4">
      {stage.step !== 'form' && stage.step !== 'result' && body && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface p-4 shadow-card">
          <div className="flex min-w-0 flex-col">
            <span className="text-md text-ink-muted">Chuyển tới</span>
            <span className="truncate font-semibold">{body.recipient_name}</span>
            <span className="truncate text-md text-ink-muted">{body.recipient_account}</span>
          </div>
          <span className="shrink-0 text-xl font-semibold text-brand-900 tabular-nums">
            {formatVnd(body.amount)}
          </span>
        </div>
      )}

      {stage.step === 'form' && (
        <TransferForm
          busy={check.isPending}
          error={check.isError ? check.error.message : null}
          caseTitle={linkedCase.data?.title}
          onSubmit={start}
        />
      )}

      {stage.step === 'asking' && (
        <>
          <AssistantChat
            turns={turns}
            current={stage.current}
            busy={answer.isPending}
            error={answer.isError ? answer.error.message : null}
            onAnswer={reply}
          />
          <Button
            variant="ghost"
            block
            disabled={answer.isPending}
            onClick={() => setStage({ step: 'result', outcome: 'cancelled', caseId: null })}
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
            onCancel={() => setStage({ step: 'result', outcome: 'cancelled', caseId: verdictCase })}
            onProceed={() => setStage({ step: 'result', outcome: 'sent', caseId: verdictCase })}
          />
        </>
      )}

      {stage.step === 'result' && body && (
        <TransferResult
          outcome={stage.outcome}
          body={body}
          caseId={stage.caseId}
          passed={stage.passed}
          onRestart={restart}
        />
      )}
    </div>
  )
}
