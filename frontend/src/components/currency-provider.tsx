"use client"

import * as React from "react"

import { useSettings } from "@/hooks/use-settings"
import { getCurrencyCode, setCurrencyCode } from "@/lib/format"

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { data: settings } = useSettings()
  // formatCurrency reads module state, so changing it does not by itself
  // invalidate anything React has already rendered — mirroring the active code
  // in state forces this subtree to re-render with the new symbol.
  const [, setActiveCode] = React.useState(getCurrencyCode)

  React.useEffect(() => {
    if (setCurrencyCode(settings?.currency)) {
      setActiveCode(getCurrencyCode())
    }
  }, [settings?.currency])

  return <>{children}</>
}
