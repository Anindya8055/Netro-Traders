"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { PaginatedResponse, Product } from "@/types"

export interface ProductFilters {
  search?: string
  category_id?: number
  supplier_id?: number
  stock_status?: string
  min_price?: number
  max_price?: number
  page?: number
  page_size?: number
}

export interface ProductPayload {
  name: string
  category_id: number
  unit_id: number
  purchase_price: number
  selling_price: number
  minimum_stock: number
  current_stock?: number
  supplier_id?: number | null
  warehouse_location?: string
  description?: string
  sku?: string
}

export function useProducts(filters: ProductFilters) {
  return useQuery({
    queryKey: ["products", filters],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Product>>("/products", { params: filters })
      return data
    },
    placeholderData: (prev) => prev,
  })
}

export function useProduct(id: number | null) {
  return useQuery({
    queryKey: ["products", id],
    queryFn: async () => {
      const { data } = await api.get<{ item: Product }>(`/products/${id}`)
      return data.item
    },
    enabled: id != null,
  })
}

export function useCreateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ProductPayload) => {
      const { data } = await api.post<{ item: Product }>("/products", payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  })
}

export function useUpdateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: Partial<ProductPayload> & { is_active?: boolean } }) => {
      const { data } = await api.put<{ item: Product }>(`/products/${id}`, payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  })
}

export function useDeleteProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/products/${id}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  })
}
