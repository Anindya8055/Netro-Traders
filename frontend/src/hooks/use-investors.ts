"use client"

import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { InvestorDetail } from "@/types"

export function useInvestor(id: number | null) {
  return useQuery({
    queryKey: ["investors", id],
    queryFn: async () => {
      const { data } = await api.get<{ item: InvestorDetail }>(`/investors/${id}`)
      return data.item
    },
    enabled: id != null,
  })
}
