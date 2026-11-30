// Trang thử tạm để gọi từng hàm API (mock hoặc thật). Xóa trước khi nộp bài.
import { useState } from 'react'
import { api, ApiError, getDeviceId, USE_MOCK } from '../api/client'
import { transferRiskyInput, transferSafeInput } from '../api/mocks/transfers'

type Result = { name: string; ok: boolean; ms: number; data: unknown }

export default function DevApiPage() {
  const [results, setResults] = useState<Result[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [caseId, setCaseId] = useState('demo-cong-an')
  const [transferId, setTransferId] = useState('')
  const [answer, setAnswer] = useState('Chỉ quen qua mạng')
  const [shareToken, setShareToken] = useState('demo-share-cong-an')

  async function run(name: string, fn: () => Promise<unknown>) {
    setBusy(name)
    const t0 = performance.now()
    try {
      const data = await fn()
      setResults((r) => [{ name, ok: true, ms: performance.now() - t0, data }, ...r])
      return data
    } catch (e) {
      const data =
        e instanceof ApiError ? { code: e.code, message: e.message, status: e.status } : String(e)
      setResults((r) => [{ name, ok: false, ms: performance.now() - t0, data }, ...r])
    } finally {
      setBusy(null)
    }
  }

  const fakeImage = () => {
    const raw = atob(
      'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAKUlEQVR42u3MQREAAAwCIPuX1hD77SAA6VEEAoFAIBAIBAKBQCAQfA8Gpwvw4qrwDDIAAAAASUVORK5CYII=',
    )
    const bytes = Uint8Array.from(raw, (ch) => ch.charCodeAt(0))
    return new Blob([bytes], { type: 'image/png' })
  }

  const buttons: [string, () => Promise<unknown>][] = [
    [
      'createCase',
      async () => {
        const c = await api.createCase({ title: 'Người lạ hỏi vay tiền', channel: 'zalo' })
        setCaseId(c.id)
        return c
      },
    ],
    ['listCases', () => api.listCases()],
    ['getCase', () => api.getCase(caseId)],
    ['getCase (không tồn tại)', () => api.getCase('khong-co')],
    ['deleteCase', () => api.deleteCase(caseId)],
    [
      'addEvidence text an toàn',
      () =>
        api.addEvidence(caseId, { kind: 'text', content: 'Chiều nay mẹ đi chợ, con về sớm nhé.' }),
    ],
    [
      'addEvidence text đáng ngờ',
      () =>
        api.addEvidence(caseId, {
          kind: 'text',
          content: 'Bạn chuyển 2 triệu vào tài khoản này giúp mình',
        }),
    ],
    [
      'addEvidence link',
      () =>
        api.addEvidence(caseId, { kind: 'link', content: 'http://quatang-mienphi.example/nhan' }),
    ],
    [
      'addEvidence qr',
      () =>
        api.addEvidence(caseId, { kind: 'qr', content: 'http://thanhtoan-nhanh.example/qr/0001' }),
    ],
    [
      'addEvidence image (lưu ảnh)',
      () => api.addEvidence(caseId, { kind: 'image', file: fakeImage(), store_image: true }),
    ],
    ['checkTransfer đi thẳng', () => api.checkTransfer(transferSafeInput)],
    [
      'checkTransfer rủi ro',
      async () => {
        const r = await api.checkTransfer(transferRiskyInput)
        setTransferId(r.transfer_id)
        return r
      },
    ],
    ['answerTransfer', () => api.answerTransfer(transferId, { answer })],
    ['listTransfers', () => api.listTransfers()],
    [
      'recordTransferOutcome (cancelled)',
      () => api.recordTransferOutcome(transferId, { outcome: 'cancelled' }),
    ],
    ['createReport', () => api.createReport(caseId, { lost_amount: 45_000_000 })],
    [
      'createShare',
      async () => {
        const s = await api.createShare(caseId)
        setShareToken(s.token)
        return s
      },
    ],
    ['getShare', () => api.getShare(shareToken)],
    ['getShare (hết hạn)', () => api.getShare('demo-share-het-han')],
    ['listOpsCases', () => api.listOpsCases()],
    ['getOpsMetrics', () => api.getOpsMetrics()],
    ['listScenarios', () => api.listScenarios()],
  ]

  const input = 'w-full rounded-lg border border-hairline px-3 py-2'

  return (
    <section className="space-y-4 px-4 pt-4">
      <h1 className="text-xl font-semibold">Thử API</h1>
      <p className="text-sm text-ink-muted">
        Chế độ: {USE_MOCK ? 'dữ liệu giả' : 'gọi backend thật'}. Mã thiết bị: {getDeviceId()}
      </p>

      <div className="grid gap-2 text-sm">
        <label>
          case_id
          <input className={input} value={caseId} onChange={(e) => setCaseId(e.target.value)} />
        </label>
        <label>
          transfer_id
          <input
            className={input}
            value={transferId}
            onChange={(e) => setTransferId(e.target.value)}
          />
        </label>
        <label>
          Câu trả lời
          <input className={input} value={answer} onChange={(e) => setAnswer(e.target.value)} />
        </label>
        <label>
          Mã chia sẻ
          <input
            className={input}
            value={shareToken}
            onChange={(e) => setShareToken(e.target.value)}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {buttons.map(([name, fn]) => (
          <button
            key={name}
            type="button"
            disabled={busy !== null}
            onClick={() => run(name, fn)}
            className="min-h-11 rounded-lg bg-brand px-3 text-md text-on-brand disabled:opacity-40"
          >
            {busy === name ? 'Đang gọi…' : name}
          </button>
        ))}
      </div>

      <ol className="space-y-3">
        {results.map((r, i) => (
          <li key={results.length - i} className="rounded-lg border border-hairline bg-surface p-3">
            <p className={r.ok ? 'font-medium text-safe' : 'font-medium text-danger'}>
              {r.ok ? 'OK' : 'Lỗi'} · {r.name} · {Math.round(r.ms)} ms
            </p>
            <pre className="mt-2 max-h-80 overflow-auto text-xs whitespace-pre-wrap">
              {JSON.stringify(r.data, null, 2)}
            </pre>
          </li>
        ))}
      </ol>
    </section>
  )
}
