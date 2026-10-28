"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import type { Role } from "@/types"
import { useAuth } from "@/hooks/use-auth"

export function RequireRole({
  roles,
  children,
}: {
  roles: Role[]
  children: React.ReactNode
}) {
  const { user, isLoading, hasRole } = useAuth()
  const router = useRouter()

  React.useEffect(() => {
    if (!isLoading && user && !hasRole(...roles)) {
      router.replace("/dashboard")
    }
  }, [isLoading, user, hasRole, roles, router])

  if (isLoading || !user || !hasRole(...roles)) {
    return null
  }

  return <>{children}</>
}
