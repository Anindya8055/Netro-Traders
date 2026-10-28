"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { PaymentMethod } from "@/types"

export interface SaleReturnItem {
  id: number
  sale_item_id: number
  product_id: number
  product_name: string | null
  quantity: number
  unit_price: number
  unit_cost: number
  total: number
}

export interface SaleReturn {
  id: number
  return_no: string
  sale_id: number
  sale_invoice_no: string | null
  customer_id: number | null
  customer: string
  created_by: string | null
  refund_method: PaymentMethod
  goods_value: number
  refund_amount: number
  credit_amount: number
  notes: string | null
  created_at: string
  items?: SaleReturnItem[]
}

export interface CreateSaleReturnPayload {
  items: { sale_item_id: number; quantity: number }[]
  refund_method?: PaymentMethod
  refund_amount: number
  notes?: string
}

export function useSaleReturns(saleId: number | null) {
  return useQuery({
    queryKey: ["sales", saleId, "returns"],
    queryFn: async () => {
      const { data } = await api.get<{ items: SaleReturn[] }>(`/sales/${saleId}/returns`)
      return data.items
    },
    enabled: saleId != null,
  })
}

export function useCreateSaleReturn(saleId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateSaleReturnPayload) => {
      const { data } = await api.post<{ item: SaleReturn }>(`/sales/${saleId}/returns`, payload)
      return data.item
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales", saleId, "returns"] })
      queryClient.invalidateQueries({ queryKey: ["sales", saleId] })
      queryClient.invalidateQueries({ queryKey: ["sales"] })
      queryClient.invalidateQueries({ queryKey: ["products"] })
      queryClient.invalidateQueries({ queryKey: ["inventory"] })
      queryClient.invalidateQueries({ queryKey: ["customers"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
