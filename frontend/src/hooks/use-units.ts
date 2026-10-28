"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { Unit } from "@/types"

export function useUnits() {
  return useQuery({
    queryKey: ["units"],
    queryFn: async () => {
      const { data } = await api.get<{ items: Unit[] }>("/units")
      return data.items
    },
  })
}

export function useCreateUnit() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { name: string; abbreviation: string }) => {
      const { data } = await api.post<{ item: Unit }>("/units", payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["units"] }),
  })
}
