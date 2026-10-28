"use client"

import * as React from "react"
import { Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Plus, Search, Pencil, Trash2, Package } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { StockBadge } from "@/components/shared/stock-badge"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCategories } from "@/hooks/use-categories"
import { useDeleteProduct, useProducts, type ProductFilters } from "@/hooks/use-products"
import { useAuth } from "@/hooks/use-auth"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency, formatNumber } from "@/lib/format"
import type { Product } from "@/types"

export default function ProductsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <ProductsPageContent />
    </Suspense>
  )
}

function ProductsPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { hasRole } = useAuth()
  const canManage = hasRole("admin")

  const [filters, setFilters] = React.useState<ProductFilters>({
    search: searchParams.get("search") ?? "",
    page: 1,
    page_size: 10,
  })
  const [deleteTarget, setDeleteTarget] = React.useState<Product | null>(null)

  const { data: categories } = useCategories()
  const { data, isLoading } = useProducts(filters)
  const deleteProduct = useDeleteProduct()

  function updateFilter<K extends keyof ProductFilters>(key: K, value: ProductFilters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }))
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteProduct.mutateAsync(deleteTarget.id)
      toast.success("Product deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete product"))
    }
  }

  return (
    <div>
      <PageHeader
        title="Products"
        description="Manage your construction materials catalog"
        actions={
          canManage && (
            <Button onClick={() => router.push("/products/new")}>
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
          )
        }
      />

      <Card className="shadow-sm">
        <CardContent>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name or SKU..."
                className="pl-8"
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
              />
            </div>
            <Select
              value={filters.category_id ? String(filters.category_id) : "all"}
              onValueChange={(v) => updateFilter("category_id", v === "all" ? undefined : Number(v))}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories?.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.stock_status ?? "all"}
              onValueChange={(v) => updateFilter("stock_status", !v || v === "all" ? undefined : v)}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Stock Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stock Status</SelectItem>
                <SelectItem value="in_stock">In Stock</SelectItem>
                <SelectItem value="low_stock">Low Stock</SelectItem>
                <SelectItem value="out_of_stock">Out of Stock</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SKU</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Purchase Price</TableHead>
                    <TableHead className="text-right">Selling Price</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead>Status</TableHead>
                    {canManage && <TableHead className="w-24 text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="text-muted-foreground">{product.sku}</TableCell>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell className="text-muted-foreground">{product.category}</TableCell>
                      <TableCell className="text-right">{formatCurrency(product.purchase_price)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(product.selling_price)}</TableCell>
                      <TableCell className="text-right">
                        {formatNumber(product.current_stock)} {product.unit}
                      </TableCell>
                      <TableCell>
                        <StockBadge status={product.stock_status} />
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => router.push(`/products/${product.id}/edit`)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(product)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={canManage ? 8 : 7}>
                        <EmptyState icon={Package} title="No products found" description="Try adjusting your search or filters, or add a new product." />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <PaginationFooter meta={data?.meta} onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))} />
      </Card>

      {canManage && (
        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Delete product?"
          description={`"${deleteTarget?.name}" will be deactivated and hidden from active listings. This can be reversed by an administrator.`}
          confirmLabel="Delete"
          isLoading={deleteProduct.isPending}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}
