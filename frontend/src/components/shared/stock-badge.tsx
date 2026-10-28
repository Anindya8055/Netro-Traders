import { Badge } from "@/components/ui/badge"
import type { StockStatus } from "@/types"

const CONFIG: Record<StockStatus, { label: string; className: string }> = {
  in_stock: { label: "In Stock", className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" },
  low_stock: { label: "Low Stock", className: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400" },
  out_of_stock: { label: "Out of Stock", className: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400" },
}

export function StockBadge({ status }: { status: StockStatus }) {
  const config = CONFIG[status]
  return <Badge className={config.className} variant="outline">{config.label}</Badge>
}
