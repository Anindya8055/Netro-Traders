import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PaginationMeta } from "@/types"

export function PaginationFooter({
  meta,
  onPageChange,
}: {
  meta: PaginationMeta | undefined
  onPageChange: (page: number) => void
}) {
  if (!meta || meta.total_items === 0) return null

  const start = (meta.page - 1) * meta.page_size + 1
  const end = Math.min(meta.page * meta.page_size, meta.total_items)

  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted-foreground">
      <span>
        Showing {start}-{end} of {meta.total_items}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </Button>
        <span className="px-2">
          Page {meta.page} of {meta.total_pages || 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={meta.page >= meta.total_pages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
