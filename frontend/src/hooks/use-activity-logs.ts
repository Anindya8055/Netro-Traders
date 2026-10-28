"use client"

import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { ActivityLog, PaginatedResponse } from "@/types"

export interface ActivityLogFilters {
  action?: string
  page?: number
  page_size?: number
}

export function useActivityLogs(filters: ActivityLogFilters) {
  return useQuery({
    queryKey: ["activity-logs", filters],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ActivityLog>>("/activity-logs", { params: filters })
      return data
    },
    placeholderData: (prev) => prev,
  })
}
