"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { Expense, PaginationMeta, PaymentMethod } from "@/types"

export interface ExpenseFilters {
  date_from?: string
  date_to?: string
  category?: string
  period_type?: string
  page?: number
  page_size?: number
}

export interface ExpenseTotals {
  count: number
  total_amount: number
}

export interface ExpensePayload {
  category: string
  amount: number
  payment_method?: PaymentMethod
  /** True when this expense is paid out of the petty-cash fund, not the till. */
  funded_by_petty_cash?: boolean
  expense_date?: string
  period_type?: string
  notes?: string
}

export function useExpenses(filters: ExpenseFilters) {
  return useQuery({
    queryKey: ["expenses", filters],
    queryFn: async () => {
      const { data } = await api.get<{ items: Expense[]; meta: PaginationMeta; totals: ExpenseTotals }>(
        "/expenses",
        { params: filters }
      )
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useCreateExpense() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ExpensePayload) => {
      const { data } = await api.post<{ item: Expense }>("/expenses", payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useUpdateExpense() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: Partial<ExpensePayload> }) => {
      const { data } = await api.put<{ item: Expense }>(`/expenses/${id}`, payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useDeleteExpense() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/expenses/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
