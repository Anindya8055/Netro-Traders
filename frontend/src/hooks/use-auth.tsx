"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { api, ensureCsrfToken, getApiErrorMessage, setCsrfToken } from "@/lib/api"
import type { Role, User } from "@/types"

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined)

async function fetchMe(): Promise<User | null> {
  try {
    const { data } = await api.get<{ user: User }>("/auth/me")
    return data.user
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const router = useRouter()

  const { data: user, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: fetchMe,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const login = React.useCallback(
    async (email: string, password: string) => {
      await ensureCsrfToken()
      try {
        const { data } = await api.post<{ user: User; csrf_token: string }>("/auth/login", { email, password })
        setCsrfToken(data.csrf_token)
        queryClient.setQueryData(["auth", "me"], data.user)
      } catch (error) {
        throw new Error(getApiErrorMessage(error, "Login failed"))
      }
    },
    [queryClient]
  )

  const logout = React.useCallback(async () => {
    try {
      await api.post("/auth/logout")
    } finally {
      setCsrfToken(null)
      queryClient.setQueryData(["auth", "me"], null)
      queryClient.clear()
      router.push("/login")
    }
  }, [queryClient, router])

  const hasRole = React.useCallback(
    (...roles: Role[]) => !!user && roles.includes(user.role),
    [user]
  )

  const value: AuthContextValue = {
    user: user ?? null,
    isLoading,
    login,
    logout,
    hasRole,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
