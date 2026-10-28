"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { PaginatedResponse, PaymentMethod, Purchase } from "@/types"

export interface PurchaseItemPayload {
  product_id: number
  quantity: number
  unit_price: number
  discount?: number
  vat?: number
}

export interface PurchasePayload {
  supplier_id: number
  items: PurchaseItemPayload[]
  amount_paid?: number
  payment_method?: PaymentMethod
  notes?: string
}

export interface PurchaseFilters {
  supplier_id?: number
  date_from?: string
  date_to?: string
  page?: number
  page_size?: number
}

export function usePurchases(filters: PurchaseFilters) {
  return useQuery({
    queryKey: ["purchases", filters],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Purchase>>("/purchases", { params: filters })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function usePurchase(id: number | null) {
  return useQuery({
    queryKey: ["purchases", id],
    queryFn: async () => {
      const { data } = await api.get<{ item: Purchase }>(`/purchases/${id}`)
      return data.item
    },
    enabled: id != null,
  })
}

export function useCreatePurchase() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: PurchasePayload) => {
      const { data } = await api.post<{ item: Purchase }>("/purchases", payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["purchases"] })
      queryClient.invalidateQueries({ queryKey: ["products"] })
      queryClient.invalidateQueries({ queryKey: ["inventory"] })
      queryClient.invalidateQueries({ queryKey: ["suppliers"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
