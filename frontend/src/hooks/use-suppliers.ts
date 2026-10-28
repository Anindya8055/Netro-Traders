"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { PaginatedResponse, Purchase, Supplier } from "@/types"

export interface SupplierPayload {
  name: string
  mobile: string
  email?: string
  address?: string
  previous_due?: number
}

export interface SupplierSummary {
  total_orders: number
  total_spent: number
  total_paid: number
  outstanding_due: number
}

export type SupplierDetail = Supplier & { summary: SupplierSummary }

export function useSupplier(id: number | null) {
  return useQuery({
    queryKey: ["suppliers", id, "detail"],
    queryFn: async () => {
      const { data } = await api.get<{ item: SupplierDetail }>(`/suppliers/${id}`)
      return data.item
    },
    enabled: id != null,
  })
}

export function useSuppliers(search?: string) {
  return useQuery({
    queryKey: ["suppliers", search],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Supplier>>("/suppliers", {
        params: { search, page_size: 100 },
      })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useSupplierPurchases(supplierId: number | null, page = 1) {
  return useQuery({
    queryKey: ["suppliers", supplierId, "purchases", page],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Purchase>>(`/suppliers/${supplierId}/purchases`, {
        params: { page, page_size: 15 },
      })
      return data
    },
    enabled: supplierId != null,
    placeholderData: (prev) => prev,
  })
}

export function useCreateSupplier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: SupplierPayload) => {
      const { data } = await api.post<{ item: Supplier }>("/suppliers", payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  })
}

export function useUpdateSupplier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: Partial<SupplierPayload> }) => {
      const { data } = await api.put<{ item: Supplier }>(`/suppliers/${id}`, payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  })
}

export function useDeleteSupplier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/suppliers/${id}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  })
}
