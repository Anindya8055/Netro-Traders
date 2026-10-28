"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { PaginationMeta, PettyCashTopUp } from "@/types"

export interface PettyCashTopUpPayload {
  amount: number
  date?: string
  note?: string
}

/** The fund's live balance — not scoped to any period, same reasoning as
 * Cash in Hand: it's a running balance, not a flow. */
export function usePettyCashBalance() {
  return useQuery({
    queryKey: ["petty-cash", "balance"],
    queryFn: async () => {
      const { data } = await api.get<{ balance: number }>("/petty-cash/balance")
      return data.balance
    },
  })
}

export function usePettyCashTopUps(page: number) {
  return useQuery({
    queryKey: ["petty-cash", "topups", page],
    queryFn: async () => {
      const { data } = await api.get<{ items: PettyCashTopUp[]; meta: PaginationMeta; balance: number }>(
        "/petty-cash/topups",
        { params: { page, page_size: 10 } }
      )
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useCreatePettyCashTopUp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: PettyCashTopUpPayload) => {
      const { data } = await api.post<{ item: PettyCashTopUp }>("/petty-cash/topups", payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["petty-cash"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useDeletePettyCashTopUp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/petty-cash/topups/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["petty-cash"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
