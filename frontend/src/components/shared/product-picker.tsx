"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { formatCurrency, formatNumber } from "@/lib/format"
import type { PaginatedResponse, Product } from "@/types"

export function ProductPicker({ onSelect, placeholder = "Search products by name or SKU...", supplierId }: {
  onSelect: (product: Product) => void
  placeholder?: string
  /** When set, only this supplier's products are shown/searched. */
  supplierId?: number
}) {
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const [debounced, setDebounced] = React.useState("")
  const rootRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const timeout = setTimeout(() => setDebounced(query), 250)
    return () => clearTimeout(timeout)
  }, [query])

  React.useEffect(() => {
    if (!open) return
    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handlePointerDown)
    return () => document.removeEventListener("mousedown", handlePointerDown)
  }, [open])

  const isSearching = debounced.length > 0

  // With no query yet, show a default list of products to pick from so the
  // user isn't staring at an empty box; once they type, this switches over
  // to filtered search results.
  const { data, isFetching } = useQuery({
    queryKey: ["product-picker", debounced, supplierId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Product>>("/products", {
        params: { search: debounced || undefined, supplier_id: supplierId, page_size: 8 },
      })
      return data
    },
    enabled: open,
  })

  return (
    <div className="relative" ref={rootRef}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
        />
      </div>

      {open && (
        <div className="absolute top-full z-50 mt-1 w-full rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md">
          {!isSearching && (
            <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
              {isFetching ? "Loading products..." : "Suggested products"}
            </p>
          )}
          <div className="max-h-64 overflow-y-auto">
            {isFetching && isSearching && <div className="px-3 py-2 text-sm text-muted-foreground">Searching...</div>}
            {!isFetching && data?.items.length === 0 && (
              <div className="px-3 py-2 text-sm text-muted-foreground">
                {supplierId && !isSearching
                  ? "This supplier has no products assigned yet"
                  : "No products found"}
              </div>
            )}
            {data?.items.map((product) => (
              <button
                key={product.id}
                type="button"
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                onClick={() => {
                  onSelect(product)
                  setQuery("")
                  setOpen(false)
                }}
              >
                <div>
                  <p className="font-medium">{product.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {product.sku} · {formatNumber(product.available_stock)} {product.unit} available
                  </p>
                </div>
                <span className="text-sm font-medium">{formatCurrency(product.selling_price)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
