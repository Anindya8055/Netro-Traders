"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { Customer, PaginatedResponse, Sale } from "@/types"

export interface CustomerPayload {
  name: string
  mobile: string
  previous_due?: number
}

export interface CustomerSummary {
  total_orders: number
  total_spent: number
  total_paid: number
  outstanding_due: number
}

export type CustomerDetail = Customer & { summary: CustomerSummary }

export function useCustomer(id: number | null) {
  return useQuery({
    queryKey: ["customers", id, "detail"],
    queryFn: async () => {
      const { data } = await api.get<{ item: CustomerDetail }>(`/customers/${id}`)
      return data.item
    },
    enabled: id != null,
  })
}

export function useCustomers(search?: string) {
  return useQuery({
    queryKey: ["customers", search],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Customer>>("/customers", {
        params: { search, page_size: 100 },
      })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useCustomerSales(customerId: number | null, page = 1) {
  return useQuery({
    queryKey: ["customers", customerId, "sales", page],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Sale>>(`/customers/${customerId}/sales`, {
        params: { page, page_size: 15 },
      })
      return data
    },
    enabled: customerId != null,
    placeholderData: (prev) => prev,
  })
}

export function useCreateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CustomerPayload) => {
      const { data } = await api.post<{ item: Customer }>("/customers", payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
  })
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: Partial<CustomerPayload> }) => {
      const { data } = await api.put<{ item: Customer }>(`/customers/${id}`, payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
  })
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/customers/${id}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
  })
}
