"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { PaginatedResponse, PaymentMethod, Sale } from "@/types"

export interface SaleItemPayload {
  product_id: number
  quantity: number
  unit_price: number
  discount?: number
  vat?: number
}

export interface SalePayload {
  customer_name?: string
  customer_phone?: string
  payment_method: PaymentMethod
  amount_paid?: number
  items: SaleItemPayload[]
  notes?: string
}

export interface SaleFilters {
  customer_id?: number
  date_from?: string
  date_to?: string
  page?: number
  page_size?: number
}

export function useSales(filters: SaleFilters) {
  return useQuery({
    queryKey: ["sales", filters],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Sale>>("/sales", { params: filters })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useSale(id: number | null) {
  return useQuery({
    queryKey: ["sales", id],
    queryFn: async () => {
      const { data } = await api.get<{ item: Sale }>(`/sales/${id}`)
      return data.item
    },
    enabled: id != null,
  })
}

export function useCreateSale() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SalePayload) => {
      const { data } = await api.post<{ item: Sale }>("/sales", payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales"] })
      queryClient.invalidateQueries({ queryKey: ["products"] })
      queryClient.invalidateQueries({ queryKey: ["inventory"] })
      queryClient.invalidateQueries({ queryKey: ["customers"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}

export function useCancelSale() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.post<{ item: Sale }>(`/sales/${id}/cancel`)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales"] })
      queryClient.invalidateQueries({ queryKey: ["products"] })
      queryClient.invalidateQueries({ queryKey: ["inventory"] })
      queryClient.invalidateQueries({ queryKey: ["customers"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
