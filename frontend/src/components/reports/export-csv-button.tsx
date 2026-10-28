"use client"

import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { API_URL } from "@/lib/api"

export function ExportCsvButton({ type }: { type: "sales" | "purchases" | "inventory" }) {
  return (
    <Button
      variant="outline"
      render={<a href={`${API_URL}/reports/export/csv?type=${type}`} target="_blank" rel="noopener noreferrer" />}
    >
      <Download className="h-4 w-4" />
      Export CSV
    </Button>
  )
}
