"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useSaleReturns, useCreateSaleReturn } from "@/hooks/use-returns"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { PaymentMethod, Sale } from "@/types"

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
]

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function RecordReturnDialog({
  sale,
  open,
  onOpenChange,
}: {
  sale: Sale
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: existingReturns } = useSaleReturns(open ? sale.id : null)
  const createReturn = useCreateSaleReturn(sale.id)

  // Quantity already returned per sale_item_id, across every prior return.
  const alreadyReturned = React.useMemo(() => {
    const map = new Map<number, number>()
    for (const ret of existingReturns ?? []) {
      for (const item of ret.items ?? []) {
        map.set(item.sale_item_id, (map.get(item.sale_item_id) ?? 0) + item.quantity)
      }
    }
    return map
  }, [existingReturns])

  const [quantities, setQuantities] = React.useState<Record<number, string>>({})
  const [refundMethod, setRefundMethod] = React.useState<PaymentMethod>("cash")
  const [refundAmount, setRefundAmount] = React.useState<string>("")
  const [refundAmountTouched, setRefundAmountTouched] = React.useState(false)
  const [notes, setNotes] = React.useState("")

  React.useEffect(() => {
    if (!open) {
      setQuantities({})
      setRefundMethod("cash")
      setRefundAmount("")
      setRefundAmountTouched(false)
      setNotes("")
    }
  }, [open])

  const lines = (sale.items ?? []).map((item) => {
    const returned = alreadyReturned.get(item.id) ?? 0
    const returnable = round2(item.quantity - returned)
    return { item, returned, returnable }
  })

  const goodsValue = round2(
    lines.reduce((sum, line) => {
      const qty = Number(quantities[line.item.id] || 0)
      if (!Number.isFinite(qty) || qty <= 0) return sum
      return sum + qty * line.item.unit_price
    }, 0)
  )

  // Default the refund field to the full goods value until the user edits it.
  React.useEffect(() => {
    if (!refundAmountTouched) {
      setRefundAmount(goodsValue > 0 ? String(goodsValue) : "")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goodsValue])

  const refundAmountNum = Number(refundAmount || 0)
  const creditAmount = round2(goodsValue - refundAmountNum)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const items = lines
      .map((line) => ({ sale_item_id: line.item.id, quantity: Number(quantities[line.item.id] || 0) }))
      .filter((line) => line.quantity > 0)

    if (items.length === 0) {
      toast.error("Enter a quantity to return for at least one item")
      return
    }
    if (!Number.isFinite(refundAmountNum) || refundAmountNum < 0) {
      toast.error("Enter a valid refund amount")
      return
    }

    try {
      await createReturn.mutateAsync({
        items,
        refund_method: refundMethod,
        refund_amount: refundAmountNum,
        notes: notes || undefined,
      })
      toast.success("Return recorded and stock restored")
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to record return"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record Return</DialogTitle>
          <DialogDescription>
            Select the quantity being returned for each item on {sale.invoice_no}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            {lines.map((line) => (
              <div
                key={line.item.id}
                className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{line.item.product_name}</p>
                  <p className="text-xs text-muted-foreground">
                    Sold {line.item.quantity} · Already returned {line.returned} · Returnable {line.returnable}
                  </p>
                </div>
                <Input
                  type="number"
                  min={0}
                  max={line.returnable}
                  step="0.001"
                  className="w-28"
                  disabled={line.returnable <= 0}
                  value={quantities[line.item.id] ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value
                    const num = Number(raw)
                    const clamped =
                      raw === "" ? "" : String(Math.min(Math.max(num, 0), line.returnable))
                    setQuantities((prev) => ({ ...prev, [line.item.id]: clamped }))
                  }}
                />
              </div>
            ))}
            {lines.length === 0 && (
              <p className="text-sm text-muted-foreground">This sale has no items.</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Refund Method</Label>
              <Select value={refundMethod} onValueChange={(v) => setRefundMethod(v as PaymentMethod)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Refund Amount (cash handed back)</Label>
              <Input
                type="number"
                min={0}
                max={goodsValue}
                step="0.01"
                value={refundAmount}
                onChange={(e) => {
                  setRefundAmountTouched(true)
                  setRefundAmount(e.target.value)
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Goods Value</p>
              <p className="money font-semibold">{formatCurrency(goodsValue)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Refund (cash)</p>
              <p className="money font-semibold">{formatCurrency(refundAmountNum)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Credit (reduces due)</p>
              <p className="money font-semibold">{formatCurrency(creditAmount)}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea rows={2} placeholder="Optional details" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createReturn.isPending}>
              {createReturn.isPending ? "Saving..." : "Record Return"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
