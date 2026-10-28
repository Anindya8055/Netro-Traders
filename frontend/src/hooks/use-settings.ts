"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { Settings } from "@/types"

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data } = await api.get<{ item: Settings }>("/settings")
      return data.item
    },
    staleTime: 5 * 60 * 1000,
  })
}

export function useUpdateSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Settings>) => {
      const { data } = await api.put<{ item: Settings }>("/settings", payload)
      return data.item
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings"] }),
  })
}
