"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCategories } from "@/hooks/use-categories"
import { useUnits } from "@/hooks/use-units"
import { useSuppliers } from "@/hooks/use-suppliers"
import { useCreateProduct } from "@/hooks/use-products"
import { getApiErrorMessage } from "@/lib/api"

export default function NewProductPage() {
  return (
    <RequireRole roles={["admin"]}>
      <NewProductContent />
    </RequireRole>
  )
}

function NewProductContent() {
  const router = useRouter()
  const { data: categories } = useCategories()
  const { data: units } = useUnits()
  const { data: suppliersData } = useSuppliers()
  const createProduct = useCreateProduct()

  const [name, setName] = React.useState("")
  const [categoryId, setCategoryId] = React.useState<string | undefined>()
  const [unitId, setUnitId] = React.useState<string | undefined>()
  const [supplierId, setSupplierId] = React.useState<string | undefined>()
  const [purchasePrice, setPurchasePrice] = React.useState<number | undefined>()
  const [sellingPrice, setSellingPrice] = React.useState<number | undefined>()
  const [openingStock, setOpeningStock] = React.useState<number | undefined>()
  const [minimumStock, setMinimumStock] = React.useState<number | undefined>()
  const [warehouseLocation, setWarehouseLocation] = React.useState("")
  const [description, setDescription] = React.useState("")

  async function handleSubmit() {
    if (name.trim().length < 2) {
      toast.error("Enter a product name")
      return
    }
    if (!categoryId) {
      toast.error("Select a category")
      return
    }
    if (!unitId) {
      toast.error("Select a unit")
      return
    }
    try {
      const product = await createProduct.mutateAsync({
        name,
        category_id: Number(categoryId),
        unit_id: Number(unitId),
        purchase_price: purchasePrice ?? 0,
        selling_price: sellingPrice ?? 0,
        current_stock: openingStock ?? 0,
        minimum_stock: minimumStock ?? 0,
        supplier_id: supplierId ? Number(supplierId) : null,
        warehouse_location: warehouseLocation || undefined,
        description: description || undefined,
      })
      toast.success(`Product "${product.name}" created`)
      router.push("/products")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to create product"))
    }
  }

  return (
    <div>
      <PageHeader title="Add Product" description="Fill in the details to add a new product to the catalog" />

      <Card className="mx-auto max-w-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Product Details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Product Name</Label>
            <Input placeholder="e.g. Portland Cement 50kg" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select
              items={categories?.map((c) => ({ value: String(c.id), label: c.name })) ?? []}
              value={categoryId}
              onValueChange={(v) => setCategoryId(v ?? undefined)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Unit</Label>
            <Select
              items={units?.map((u) => ({ value: String(u.id), label: `${u.name} (${u.abbreviation})` })) ?? []}
              value={unitId}
              onValueChange={(v) => setUnitId(v ?? undefined)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select unit" />
              </SelectTrigger>
              <SelectContent>
                {units?.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name} ({u.abbreviation})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Supplier</Label>
            <Select
              items={suppliersData?.items.map((s) => ({ value: String(s.id), label: s.name })) ?? []}
              value={supplierId}
              onValueChange={(v) => setSupplierId(v ?? undefined)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Optional" />
              </SelectTrigger>
              <SelectContent>
                {suppliersData?.items.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Purchase Price</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={purchasePrice ?? ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setPurchasePrice(e.target.valueAsNumber || undefined)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Selling Price</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={sellingPrice ?? ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setSellingPrice(e.target.valueAsNumber || undefined)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Opening Stock</Label>
            <Input
              type="number"
              step="0.001"
              min="0"
              value={openingStock ?? ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setOpeningStock(e.target.valueAsNumber || undefined)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Minimum Stock</Label>
            <Input
              type="number"
              step="0.001"
              min="0"
              value={minimumStock ?? ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setMinimumStock(e.target.valueAsNumber || undefined)}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Warehouse Location</Label>
            <Input
              placeholder="e.g. Shelf A-3, Yard 2"
              value={warehouseLocation}
              onChange={(e) => setWarehouseLocation(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Description</Label>
            <Textarea
              rows={3}
              placeholder="Optional notes about this product"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="outline" onClick={() => router.push("/products")}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={createProduct.isPending}>
              {createProduct.isPending ? "Saving..." : "Add Product"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
