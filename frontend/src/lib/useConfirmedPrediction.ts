import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { api } from '../api/client'
import { caseKeys, useCases } from '../api/queries'

const DISMISSED_TOAST_KEY = 'vi_an_tam_dismissed_pred_toast'
const MAX_CHECKED_CASES = 5

export type ConfirmedPredictionNotice = {
  caseId: string
  caseTitle: string
  key: string
  confirmedAt: string
}

/** Đọc danh sách thông báo dự đoán đã bấm đóng. Trả mảng rỗng nếu trình duyệt chặn lưu. */
export function readDismissedPredictions(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_TOAST_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Ghi thêm một mã thông báo dự đoán đã đóng vào localStorage. */
export function dismissPredictionNotice(key: string): string[] {
  const next = [...new Set([...readDismissedPredictions(), key])].slice(-20)
  try {
    window.localStorage.setItem(DISMISSED_TOAST_KEY, JSON.stringify(next))
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage
  }
  return next
}

/**
  Tìm dự đoán vừa thành sự thật mới nhất trong các hồ sơ của thiết bị này (không tính hồ sơ mẫu).
  Dùng lại dữ liệu cases sẵn có, không gọi thêm endpoint mới.
*/
export function useConfirmedPrediction(): ConfirmedPredictionNotice | null {
  const { data } = useCases()

  const ownCases = useMemo(() => {
    const items = data?.items ?? []
    return items.filter((c) => !c.is_demo && c.evidence_count > 0).slice(0, MAX_CHECKED_CASES)
  }, [data])

  const detailQueries = useQueries({
    queries: ownCases.map((c) => ({
      queryKey: caseKeys.detail(c.id),
      queryFn: () => api.getCase(c.id),
      staleTime: 30_000,
    })),
  })

  return useMemo(() => {
    let best: ConfirmedPredictionNotice | null = null
    for (const q of detailQueries) {
      const detail = q.data
      if (!detail || detail.is_demo) continue
      for (const pred of detail.predictions) {
        if (pred.status !== 'confirmed') continue
        const stamp = pred.confirmed_at ?? pred.created_at
        const candidate: ConfirmedPredictionNotice = {
          caseId: detail.id,
          caseTitle: detail.title,
          key: `${detail.id}|${pred.confirmed_by_evidence_id ?? pred.created_at}|${pred.text}`,
          confirmedAt: stamp,
        }
        if (!best || candidate.confirmedAt.localeCompare(best.confirmedAt) > 0) {
          best = candidate
        }
      }
    }
    return best
  }, [detailQueries])
}
