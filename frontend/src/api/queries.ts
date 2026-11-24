// Hook TanStack Query cho hồ sơ nghi vấn. Màn hình chỉ gọi các hook này, không gọi api trực tiếp.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { AddEvidenceInput, Case, CreateCaseRequest, TransferCheckRequest } from './types'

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
