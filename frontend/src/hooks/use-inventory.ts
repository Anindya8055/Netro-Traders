"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { invalidateMoneyQueries } from "@/lib/query-keys"
import type { AdjustmentReason, InventoryLog, PaginatedResponse, Product } from "@/types"

export interface InventoryFilters {
  page?: number
  page_size?: number
}

export function useInventoryOverview(filters: InventoryFilters) {
  return useQuery({
    queryKey: ["inventory", "overview", filters],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Product>>("/inventory", { params: filters })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useInventoryAlerts() {
  return useQuery({
    queryKey: ["inventory", "alerts"],
    queryFn: async () => {
      const { data } = await api.get<{ low_stock: Product[]; out_of_stock: Product[] }>("/inventory/alerts")
      return data
    },
  })
}

export interface InventoryLogFilters {
  product_id?: number
  movement_type?: string
  page?: number
  page_size?: number
}

export function useInventoryLogs(filters: InventoryLogFilters) {
  return useQuery({
    queryKey: ["inventory", "logs", filters],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<InventoryLog>>("/inventory/logs", { params: filters })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export interface AdjustmentPayload {
  product_id: number
  quantity_change: number
  reason: AdjustmentReason
  note?: string
}

export function useCreateAdjustment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: AdjustmentPayload) => {
      const { data } = await api.post("/inventory/adjustments", payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] })
      queryClient.invalidateQueries({ queryKey: ["products"] })
      invalidateMoneyQueries(queryClient)
    },
  })
}
