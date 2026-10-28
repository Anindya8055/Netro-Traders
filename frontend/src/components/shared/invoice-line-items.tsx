"use client"

import type { FocusEvent } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ProductPicker } from "@/components/shared/product-picker"
import { formatCurrency, formatNumber } from "@/lib/format"
import type { Product } from "@/types"

export interface LineItemDraft {
  product: Product
  quantity: number
  unit_price: number
  discount: number
  vat: number
}

export function lineItemTotal(item: LineItemDraft): number {
  return item.quantity * item.unit_price - item.discount + item.vat
}

// Select the field's contents on focus so typing replaces the existing
// value instead of appending to it (fixes the "045" leading-zero problem).
function selectOnFocus(e: FocusEvent<HTMLInputElement>) {
  e.target.select()
}

export function InvoiceLineItems({
  items,
  onAdd,
  onChange,
  onRemove,
  lockUnitPrice = false,
  supplierId,
}: {
  items: LineItemDraft[]
  onAdd: (product: Product) => void
  onChange: (index: number, patch: Partial<LineItemDraft>) => void
  onRemove: (index: number) => void
  /** When true, the unit price is shown as fixed text (managers can't change it). */
  lockUnitPrice?: boolean
  /** When set, the product picker only shows this supplier's products. */
  supplierId?: number
}) {
  return (
    <div className="flex flex-1 flex-col space-y-3">
      <ProductPicker onSelect={onAdd} supplierId={supplierId} />

      <div className="flex-1 overflow-x-auto rounded-lg border border-border">
        <Table className="h-full">
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="w-16">Qty</TableHead>
              <TableHead className="w-20">Unit Price</TableHead>
              <TableHead className="w-16">Discount</TableHead>
              <TableHead className="w-16">VAT</TableHead>
              <TableHead className="w-20 text-right">Total</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item, index) => (
              <TableRow key={`${item.product.id}-${index}`}>
                <TableCell>
                  <p className="font-medium">{item.product.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.product.sku} · {item.product.unit}
                  </p>
                </TableCell>
                <TableCell className="px-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    className="px-1.5 text-sm"
                    value={item.quantity}
                    onFocus={selectOnFocus}
                    onChange={(e) => onChange(index, { quantity: e.target.valueAsNumber || 0 })}
                  />
                </TableCell>
                <TableCell className="px-1.5">
                  {lockUnitPrice ? (
                    <span className="block px-1 text-sm tabular-nums">{formatCurrency(item.unit_price)}</span>
                  ) : (
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      className="px-1.5 text-sm"
                      value={item.unit_price}
                      onFocus={selectOnFocus}
                      onChange={(e) => onChange(index, { unit_price: e.target.valueAsNumber || 0 })}
                    />
                  )}
                </TableCell>
                <TableCell className="px-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    className="px-1.5 text-sm"
                    value={item.discount}
                    onFocus={selectOnFocus}
                    onChange={(e) => onChange(index, { discount: e.target.valueAsNumber || 0 })}
                  />
                </TableCell>
                <TableCell className="px-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    className="px-1.5 text-sm"
                    value={item.vat}
                    onFocus={selectOnFocus}
                    onChange={(e) => onChange(index, { vat: e.target.valueAsNumber || 0 })}
                  />
                </TableCell>
                <TableCell className="px-1.5 text-right text-sm font-medium">{formatCurrency(lineItemTotal(item))}</TableCell>
                <TableCell className="px-1">
                  <Button type="button" variant="ghost" size="icon" onClick={() => onRemove(index)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow className="h-full hover:bg-transparent">
                <TableCell colSpan={7} className="h-full py-16 text-center text-sm text-muted-foreground">
                  Search and add products to build this invoice
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {items.length > 0 && (
        <p className="text-right text-sm text-muted-foreground">
          {formatNumber(items.length)} line item{items.length === 1 ? "" : "s"}
        </p>
      )}
    </div>
  )
}
