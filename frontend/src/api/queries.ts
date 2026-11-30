// Hook TanStack Query cho mọi màn hình. Màn hình chỉ gọi các hook này, không gọi api trực tiếp.
import { useCallback, useEffect, useRef } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from './client'
import type {
  AddEvidenceInput,
  Case,
  ClusterReviewStatus,
  CreateCaseRequest,
  OpsClustersResponse,
  ReportRequest,
  TransferCheckRequest,
  TransferOutcome,
} from './types'

export const caseKeys = {
  all: ['cases'] as const,
  list: () => [...caseKeys.all, 'list'] as const,
  detail: (id: string) => [...caseKeys.all, 'detail', id] as const,
}

export function useCases() {
  return useQuery({ queryKey: caseKeys.list(), queryFn: api.listCases })
}

export function useCase(id: string) {
  return useQuery({
    queryKey: caseKeys.detail(id),
    queryFn: () => api.getCase(id),
    enabled: !!id,
  })
}

export function useCreateCase() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateCaseRequest) => api.createCase(body),
    onSuccess: (created: Case) => {
      qc.setQueryData(caseKeys.detail(created.id), created)
      void qc.invalidateQueries({ queryKey: caseKeys.list() })
    },
  })
}

export function useDeleteCase() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteCase(id),
    onSuccess: (_data, id) => {
      qc.removeQueries({ queryKey: caseKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: caseKeys.list() })
      void qc.invalidateQueries({ queryKey: opsKeys.cases() })
      void qc.invalidateQueries({ queryKey: opsKeys.clusters() })
    },
  })
}

/** Thêm bằng chứng. Request chờ AI phân tích xong (tối đa 60 giây) rồi trả hồ sơ mới. */
export function useAddEvidence(caseId: string) {
  const qc = useQueryClient()
  const controllerRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef(0)

  useEffect(
    () => () => {
      requestSeqRef.current += 1
      controllerRef.current?.abort()
      controllerRef.current = null
    },
    [],
  )

  const mutation = useMutation({
    mutationFn: async (input: AddEvidenceInput) => {
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller
      const seq = ++requestSeqRef.current
      const res = await api.addEvidence(caseId, input, controller.signal)
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        throw new DOMException('Đã hủy yêu cầu', 'AbortError')
      }
      return res
    },
    onSuccess: (res) => {
      qc.setQueryData(caseKeys.detail(caseId), res.case)
      void qc.invalidateQueries({ queryKey: caseKeys.list() })
    },
  })

  const { reset } = mutation
  const cancel = useCallback(() => {
    requestSeqRef.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    reset()
  }, [reset])

  return { ...mutation, cancel }
}

export const transferKeys = {
  all: ['transfers'] as const,
  list: () => [...transferKeys.all, 'list'] as const,
}

export function useTransfers(limit = 50) {
  return useInfiniteQuery({
    queryKey: transferKeys.list(),
    queryFn: ({ pageParam }) => api.listTransfers({ limit, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
}

export function useCheckTransfer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TransferCheckRequest) => api.checkTransfer(body),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: transferKeys.all })
      if (res.status === 'verdict' && res.verdict.case_id) {
        void qc.invalidateQueries({ queryKey: caseKeys.list() })
      }
    },
  })
}

export function useAnswerTransfer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: string }) =>
      api.answerTransfer(id, { answer }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: transferKeys.all })
      if (res.status === 'verdict' && res.verdict.case_id) {
        void qc.invalidateQueries({ queryKey: caseKeys.list() })
      }
    },
  })
}

export function useRecordTransferOutcome() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, outcome }: { id: string; outcome: TransferOutcome }) =>
      api.recordTransferOutcome(id, { outcome }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: transferKeys.all })
    },
  })
}

export function useReport(caseId: string) {
  const controllerRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef(0)

  useEffect(
    () => () => {
      requestSeqRef.current += 1
      controllerRef.current?.abort()
      controllerRef.current = null
    },
    [],
  )

  const mutation = useMutation({
    mutationFn: async (body: ReportRequest) => {
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller
      const seq = ++requestSeqRef.current
      const res = await api.createReport(caseId, body, controller.signal)
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        throw new DOMException('Đã hủy yêu cầu', 'AbortError')
      }
      return res
    },
  })

  const { reset } = mutation
  const cancel = useCallback(() => {
    requestSeqRef.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    reset()
  }, [reset])

  return { ...mutation, cancel }
}

export function useCreateShare(caseId: string) {
  return useMutation({ mutationFn: () => api.createShare(caseId) })
}

export function useShare(token: string) {
  return useQuery({
    queryKey: ['share', token],
    queryFn: () => api.getShare(token),
    // Link sai hoặc hết hạn thì không thử lại
    retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 1,
  })
}

export const opsKeys = {
  all: ['ops'] as const,
  cases: () => [...opsKeys.all, 'cases'] as const,
  clusters: () => [...opsKeys.all, 'clusters'] as const,
}

export function useOpsCases(limit = 30) {
  return useInfiniteQuery({
    queryKey: opsKeys.cases(),
    queryFn: ({ pageParam }) => api.listOpsCases({ limit, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
}

export function useOpsClusters() {
  return useQuery({ queryKey: opsKeys.clusters(), queryFn: api.listOpsClusters })
}

export function useReviewOpsCluster() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ clusterId, status }: { clusterId: string; status: ClusterReviewStatus }) =>
      api.reviewOpsCluster(clusterId, { status }),
    onSuccess: (updated) => {
      qc.setQueryData<OpsClustersResponse>(opsKeys.clusters(), (prev) =>
        prev
          ? {
              items: prev.items.map((cl) => (cl.id === updated.id ? updated : cl)),
            }
          : prev,
      )
      void qc.invalidateQueries({ queryKey: opsKeys.clusters() })
    },
  })
}

export function useOpsMetrics() {
  return useQuery({ queryKey: ['ops', 'metrics'], queryFn: api.getOpsMetrics })
}

export const scenarioKeys = {
  all: ['scenarios'] as const,
}

export function useScenarios() {
  return useQuery({
    queryKey: scenarioKeys.all,
    queryFn: api.listScenarios,
    staleTime: 10 * 60 * 1000,
  })
}

export function useLookup(q: string) {
  const trimmed = q.trim()
  return useQuery({
    queryKey: ['lookup', trimmed],
    queryFn: () => api.lookup(trimmed),
    enabled: trimmed.length > 0,
    retry: (n, e) =>
      !(e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) && n < 1,
  })
}
