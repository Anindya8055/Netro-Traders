"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { Investment, InvestmentRepayment, PaginationMeta } from "@/types"

export interface InvestmentFilters {
  date_from?: string
  date_to?: string
  type?: string
  page?: number
  page_size?: number
}

export interface InvestmentTotals {
  count: number
  total_amount: number
  total_investor: number
  total_bank_loan: number
  total_others: number
}

export interface InvestmentPayload {
  type: string
  source_name: string
  /** Required when type is "investor" — the account key. */
  phone?: string
  /** Only meaningful when type is "bank_loan". */
  loan_type?: string
  amount: number
  interest_rate?: number | null
  investment_date?: string
  notes?: string
}

export function useInvestments(filters: InvestmentFilters) {
  return useQuery({
    queryKey: ["investments", filters],
    queryFn: async () => {
      const { data } = await api.get<{ items: Investment[]; meta: PaginationMeta; totals: InvestmentTotals }>(
        "/investments",
        { params: filters }
      )
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useCreateInvestment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: InvestmentPayload) => {
      const { data } = await api.post<{ item: Investment }>("/investments", payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] })
      queryClient.invalidateQueries({ queryKey: ["investors"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useUpdateInvestment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: Partial<InvestmentPayload> }) => {
      const { data } = await api.put<{ item: Investment }>(`/investments/${id}`, payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] })
      queryClient.invalidateQueries({ queryKey: ["investors"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useDeleteInvestment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/investments/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investments"] })
      queryClient.invalidateQueries({ queryKey: ["investors"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export interface InvestmentRepaymentTotals {
  total_repaid_principal: number
  outstanding_principal: number
  total_repaid_interest: number
}

export interface InvestmentRepaymentPayload {
  type: "principal" | "interest"
  amount: number
  repayment_date?: string
  notes?: string
}

export function useInvestmentRepayments(investmentId: number | null) {
  return useQuery({
    queryKey: ["investment-repayments", investmentId],
    queryFn: async () => {
      const { data } = await api.get<{ items: InvestmentRepayment[]; totals: InvestmentRepaymentTotals }>(
        `/investments/${investmentId}/repayments`
      )
      return data
    },
    enabled: investmentId != null,
  })
}

export function useCreateInvestmentRepayment(investmentId: number | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: InvestmentRepaymentPayload) => {
      const { data } = await api.post<{ item: InvestmentRepayment }>(
        `/investments/${investmentId}/repayments`,
        payload
      )
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investment-repayments", investmentId] })
      queryClient.invalidateQueries({ queryKey: ["investments"] })
      // An investor's account page rolls up every one of their investments'
      // repayments into its own balance — that needs refreshing too.
      queryClient.invalidateQueries({ queryKey: ["investors"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useDeleteInvestmentRepayment(investmentId: number | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (repaymentId: number) => {
      await api.delete(`/investments/${investmentId}/repayments/${repaymentId}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["investment-repayments", investmentId] })
      queryClient.invalidateQueries({ queryKey: ["investments"] })
      queryClient.invalidateQueries({ queryKey: ["investors"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
