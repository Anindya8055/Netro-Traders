"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ProductPicker } from "@/components/shared/product-picker"
import { useCreateAdjustment } from "@/hooks/use-inventory"
import { getApiErrorMessage } from "@/lib/api"
import { formatNumber } from "@/lib/format"
import type { AdjustmentReason, Product } from "@/types"

const REASONS: { value: AdjustmentReason; label: string }[] = [
  { value: "damage", label: "Damage" },
  { value: "missing", label: "Missing" },
  { value: "correction", label: "Correction" },
  { value: "manual", label: "Manual Adjustment" },
]

const adjustmentSchema = z.object({
  direction: z.enum(["increase", "decrease"]),
  quantity: z.number().min(0.001, "Enter a quantity greater than zero"),
  reason: z.enum(["damage", "missing", "correction", "manual"], { error: "Select a reason" }),
  note: z.string().optional(),
})

type AdjustmentFormValues = z.infer<typeof adjustmentSchema>

export function StockAdjustmentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [product, setProduct] = React.useState<Product | null>(null)
  const createAdjustment = useCreateAdjustment()

  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: { direction: "increase", quantity: 0, reason: "manual", note: "" },
  })

  React.useEffect(() => {
    if (!open) {
      setProduct(null)
      form.reset({ direction: "increase", quantity: 0, reason: "manual", note: "" })
    }
  }, [open, form])

  async function onSubmit(values: AdjustmentFormValues) {
    if (!product) {
      toast.error("Select a product to adjust")
      return
    }
    const signedQuantity = values.direction === "increase" ? values.quantity : -values.quantity
    try {
      await createAdjustment.mutateAsync({
        product_id: product.id,
        quantity_change: signedQuantity,
        reason: values.reason,
        note: values.note || undefined,
      })
      toast.success("Stock adjustment recorded")
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to record adjustment"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Stock Adjustment</DialogTitle>
          <DialogDescription>Manually increase or decrease stock for damage, loss, or corrections.</DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">Product</label>
          <ProductPicker onSelect={setProduct} />
          {product && (
            <p className="text-sm text-muted-foreground">
              Selected: <span className="font-medium text-foreground">{product.name}</span> — current stock{" "}
              {formatNumber(product.current_stock)} {product.unit}
            </p>
          )}
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="direction"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Direction</FormLabel>
                  <Select value={field.value} onValueChange={(v) => field.onChange(v ?? "increase")}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="increase">Increase Stock</SelectItem>
                      <SelectItem value="decrease">Decrease Stock</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="quantity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quantity</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min="0.001"
                      step="0.001"
                      {...field}
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Reason</FormLabel>
                  <Select value={field.value} onValueChange={(v) => field.onChange(v ?? "manual")}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {REASONS.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Note</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Optional details" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createAdjustment.isPending}>
                {createAdjustment.isPending ? "Saving..." : "Record Adjustment"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
