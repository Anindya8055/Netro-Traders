"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { User } from "@/types"

export interface ProfilePayload {
  full_name?: string
  current_password?: string
  password?: string
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ProfilePayload) => {
      const { data } = await api.put<{ user: User }>("/auth/profile", payload)
      return data.user
    },
    onSuccess: (user) => {
      queryClient.setQueryData(["auth", "me"], user)
    },
  })
}
