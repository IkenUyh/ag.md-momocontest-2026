// Hook TanStack Query cho mọi màn hình. Màn hình chỉ gọi các hook này, không gọi api trực tiếp.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from './client'
import type {
  AddEvidenceInput,
  Case,
  CreateCaseRequest,
  ReportRequest,
  TransferCheckRequest,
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
      void qc.invalidateQueries({ queryKey: ['ops', 'cases'] })
    },
  })
}

/** Thêm bằng chứng. Request chờ AI phân tích xong (tối đa 60 giây) rồi trả hồ sơ mới. */
export function useAddEvidence(caseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AddEvidenceInput) => api.addEvidence(caseId, input),
    onSuccess: (res) => {
      qc.setQueryData(caseKeys.detail(caseId), res.case)
      void qc.invalidateQueries({ queryKey: caseKeys.list() })
    },
  })
}

export function useCheckTransfer() {
  return useMutation({ mutationFn: (body: TransferCheckRequest) => api.checkTransfer(body) })
}

export function useAnswerTransfer() {
  return useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: string }) =>
      api.answerTransfer(id, { answer }),
  })
}

export function useReport(caseId: string) {
  return useMutation({
    mutationFn: (body: ReportRequest) => api.createReport(caseId, body),
  })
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

export function useOpsCases() {
  return useQuery({ queryKey: ['ops', 'cases'], queryFn: api.listOpsCases })
}

export function useOpsClusters() {
  return useQuery({ queryKey: ['ops', 'clusters'], queryFn: api.listOpsClusters })
}

export function useScenarios() {
  return useQuery({
    queryKey: ['scenarios'],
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
