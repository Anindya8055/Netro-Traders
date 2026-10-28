"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { UserCheck } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { InvoiceLineItems, lineItemTotal, type LineItemDraft } from "@/components/shared/invoice-line-items"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useSuppliers } from "@/hooks/use-suppliers"
import { useCreatePurchase } from "@/hooks/use-purchases"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { PaymentMethod, Product } from "@/types"

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
]

export default function NewPurchasePage() {
  return (
    <RequireRole roles={["admin"]}>
      <NewPurchaseContent />
    </RequireRole>
  )
}

function NewPurchaseContent() {
  const router = useRouter()
  const { data: suppliersData } = useSuppliers()
  const createPurchase = useCreatePurchase()

  const [supplierId, setSupplierId] = React.useState<string | undefined>()
  const [notes, setNotes] = React.useState("")
  const [items, setItems] = React.useState<LineItemDraft[]>([])
  const [amountPaid, setAmountPaid] = React.useState<number | undefined>()
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("cash")

  const selectedSupplier = React.useMemo(
    () => suppliersData?.items.find((s) => String(s.id) === supplierId),
    [suppliersData, supplierId]
  )
  const supplierItems = React.useMemo(
    () => suppliersData?.items.map((s) => ({ value: String(s.id), label: s.name })) ?? [],
    [suppliersData]
  )

  function addItem(product: Product) {
    setItems((prev) => {
      const existing = prev.findIndex((i) => i.product.id === product.id)
      if (existing >= 0) {
        const next = [...prev]
        next[existing] = { ...next[existing], quantity: next[existing].quantity + 1 }
        return next
      }
      return [...prev, { product, quantity: 1, unit_price: product.purchase_price, discount: 0, vat: 0 }]
    })
  }

  function updateItem(index: number, patch: Partial<LineItemDraft>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0)
  const discountTotal = items.reduce((sum, i) => sum + i.discount, 0)
  const vatTotal = items.reduce((sum, i) => sum + i.vat, 0)
  const itemsTotal = items.reduce((sum, i) => sum + lineItemTotal(i), 0)
  const previousDue = selectedSupplier?.previous_due ?? 0
  const grandTotal = itemsTotal + previousDue
  const paid = amountPaid ?? grandTotal
  // Not clamped at zero: paying more than the grand total is allowed and
  // pushes the supplier's balance into credit, mirroring the backend.
  const dueAmount = grandTotal - paid

  async function handleSubmit() {
    if (!supplierId) {
      toast.error("Select a supplier")
      return
    }
    if (items.length === 0) {
      toast.error("Add at least one product")
      return
    }
    try {
      const purchase = await createPurchase.mutateAsync({
        supplier_id: Number(supplierId),
        notes: notes || undefined,
        amount_paid: paid,
        payment_method: paymentMethod,
        items: items.map((i) => ({
          product_id: i.product.id,
          quantity: i.quantity,
          unit_price: i.unit_price,
          discount: i.discount,
          vat: i.vat,
        })),
      })
      toast.success(`Purchase ${purchase.invoice_no} recorded`)
      router.push(`/purchases/${purchase.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to create purchase"))
    }
  }

  return (
    <div>
      <PageHeader title="New Purchase" description="Record a purchase invoice from a supplier" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col space-y-4 lg:col-span-2">
          <Card className="flex flex-1 flex-col shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Line Items</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              <InvoiceLineItems
                items={items}
                onAdd={addItem}
                onChange={updateItem}
                onRemove={removeItem}
                supplierId={selectedSupplier?.id}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Invoice Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Supplier</Label>
                <Select
                  items={supplierItems}
                  value={supplierId}
                  onValueChange={(v) => setSupplierId(v ?? undefined)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliersData?.items.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedSupplier && previousDue > 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-destructive">
                    <UserCheck className="h-3.5 w-3.5" />
                    Existing due {formatCurrency(previousDue)}
                  </p>
                )}
                {selectedSupplier && previousDue < 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-sky-600 dark:text-sky-400">
                    <UserCheck className="h-3.5 w-3.5" />
                    Existing credit {formatCurrency(Math.abs(previousDue))} — applied to this purchase
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod((v as PaymentMethod) ?? "cash")}>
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
                <Label>Amount Paid</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={formatCurrency(grandTotal)}
                  value={amountPaid ?? ""}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAmountPaid(e.target.valueAsNumber || undefined)}
                />
                <p className="text-xs text-muted-foreground">
                  Leave blank to record the full amount as paid.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea rows={3} placeholder="Optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span>-{formatCurrency(discountTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT</span>
                <span>+{formatCurrency(vatTotal)}</span>
              </div>
              {previousDue > 0 && (
                <div className="flex justify-between font-medium text-destructive">
                  <span>Previous Due</span>
                  <span>+{formatCurrency(previousDue)}</span>
                </div>
              )}
              {previousDue < 0 && (
                <div className="flex justify-between font-medium text-sky-600 dark:text-sky-400">
                  <span>Previous Credit</span>
                  <span>-{formatCurrency(Math.abs(previousDue))}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Grand Total</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount Paid</span>
                <span>{formatCurrency(paid)}</span>
              </div>
              <div
                className={`flex justify-between rounded-md px-2 py-1.5 text-base font-semibold ${
                  dueAmount > 0
                    ? "bg-destructive/10 text-destructive"
                    : dueAmount < 0
                      ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                      : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                <span>{dueAmount < 0 ? "Resulting Credit" : "Due"}</span>
                <span>{formatCurrency(Math.abs(dueAmount))}</span>
              </div>
              <Button className="mt-2 w-full" onClick={handleSubmit} disabled={createPurchase.isPending}>
                {createPurchase.isPending ? "Saving..." : "Generate Purchase Invoice"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
