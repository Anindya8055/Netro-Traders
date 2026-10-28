"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { UserCheck } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { InvoiceLineItems, lineItemTotal, type LineItemDraft } from "@/components/shared/invoice-line-items"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCustomers } from "@/hooks/use-customers"
import { useCreateSale } from "@/hooks/use-sales"
import { useAuth } from "@/hooks/use-auth"
import { useSettings } from "@/hooks/use-settings"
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

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/** True when a line's VAT still matches what the shop tax rate would produce. */
function isDefaultVat(item: LineItemDraft, defaultVat: (qty: number, price: number) => number): boolean {
  return Math.abs(item.vat - defaultVat(item.quantity, item.unit_price)) < 0.01
}

export default function NewSalePage() {
  const router = useRouter()
  const createSale = useCreateSale()
  const { hasRole } = useAuth()
  const isAdmin = hasRole("admin")
  const { data: settings } = useSettings()
  const taxRate = settings?.tax_rate ?? 0

  const [customerName, setCustomerName] = React.useState("")
  const [customerPhone, setCustomerPhone] = React.useState("")
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("cash")
  const [amountPaid, setAmountPaid] = React.useState<number | undefined>()
  const [items, setItems] = React.useState<LineItemDraft[]>([])

  // Look up an existing customer as the phone number is typed, so the
  // cashier sees "returning customer" and their name auto-fills.
  const [debouncedPhone, setDebouncedPhone] = React.useState("")
  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedPhone(customerPhone.trim()), 300)
    return () => clearTimeout(t)
  }, [customerPhone])

  const { data: matchData } = useCustomers(debouncedPhone.length >= 4 ? debouncedPhone : undefined)
  const existingCustomer = React.useMemo(
    () => matchData?.items.find((c) => c.mobile === debouncedPhone.trim()),
    [matchData, debouncedPhone]
  )

  React.useEffect(() => {
    if (existingCustomer && !customerName.trim()) {
      setCustomerName(existingCustomer.name)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingCustomer])

  // The shop's configured tax rate seeds each line's VAT. It stays a plain
  // editable number afterwards, so a cashier can still override it per line.
  const defaultVat = React.useCallback(
    (quantity: number, unitPrice: number) => round2((quantity * unitPrice * taxRate) / 100),
    [taxRate]
  )

  function addItem(product: Product) {
    setItems((prev) => {
      const existing = prev.findIndex((i) => i.product.id === product.id)
      if (existing >= 0) {
        const next = [...prev]
        const item = next[existing]
        const quantity = item.quantity + 1
        next[existing] = {
          ...item,
          quantity,
          // Only re-derive VAT if it is still the untouched default.
          vat: isDefaultVat(item, defaultVat) ? defaultVat(quantity, item.unit_price) : item.vat,
        }
        return next
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unit_price: product.selling_price,
          discount: 0,
          vat: defaultVat(1, product.selling_price),
        },
      ]
    })
  }

  function updateItem(index: number, patch: Partial<LineItemDraft>) {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item
        const next = { ...item, ...patch }
        // Keep an untouched VAT in step with quantity/price edits.
        if (patch.vat === undefined && isDefaultVat(item, defaultVat)) {
          next.vat = defaultVat(next.quantity, next.unit_price)
        }
        return next
      })
    )
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  function clearCart() {
    setItems([])
  }

  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0)
  const discountTotal = items.reduce((sum, i) => sum + i.discount, 0)
  const vatTotal = items.reduce((sum, i) => sum + i.vat, 0)
  const itemsTotal = items.reduce((sum, i) => sum + lineItemTotal(i), 0)
  // A returning customer's outstanding balance is added on top of the items.
  const previousDue = existingCustomer?.previous_due ?? 0
  const grandTotal = itemsTotal + previousDue
  const paid = amountPaid ?? grandTotal
  const changeDue = Math.max(paid - grandTotal, 0)
  const dueAmount = Math.max(grandTotal - paid, 0)

  const customerReady = customerName.trim().length > 0 && customerPhone.trim().length > 0
  // With an empty cart, checkout is only valid as a pure due-settlement
  // payment against an existing balance.
  const isDueOnlyCheckout = items.length === 0
  const canCheckout =
    customerReady &&
    !createSale.isPending &&
    (items.length > 0 || (previousDue > 0 && paid > 0))

  async function handleCheckout() {
    if (items.length === 0 && previousDue <= 0) {
      toast.error("Add at least one product to the cart")
      return
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error("Enter the customer's name and phone number")
      return
    }
    if (isDueOnlyCheckout && paid <= 0) {
      toast.error("Enter an amount to pay towards the due")
      return
    }
    for (const item of items) {
      if (item.quantity > item.product.available_stock) {
        toast.error(`Insufficient stock for "${item.product.name}"`)
        return
      }
    }

    try {
      const sale = await createSale.mutateAsync({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        payment_method: paymentMethod,
        amount_paid: paid,
        items: items.map((i) => ({
          product_id: i.product.id,
          quantity: i.quantity,
          unit_price: i.unit_price,
          discount: i.discount,
          vat: i.vat,
        })),
      })
      toast.success(
        isDueOnlyCheckout ? `Due payment recorded — ${sale.invoice_no}` : `Sale ${sale.invoice_no} completed`
      )
      clearCart()
      router.push(`/sales/${sale.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to complete sale"))
    }
  }

  return (
    <div>
      <PageHeader title="New Sale" description="Point of sale — search products, build the cart, and checkout" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col space-y-4 lg:col-span-2">
          <Card className="flex flex-1 flex-col shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Cart</CardTitle>
              {items.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearCart}>
                  Clear cart
                </Button>
              )}
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              <InvoiceLineItems
                items={items}
                onAdd={addItem}
                onChange={updateItem}
                onRemove={removeItem}
                lockUnitPrice={!isAdmin}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Customer & Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>
                  Customer Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  placeholder="e.g. Rahim Uddin"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>
                  Phone Number <span className="text-destructive">*</span>
                </Label>
                <Input
                  placeholder="e.g. 01XXXXXXXXX"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
                {existingCustomer && (
                  <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                    <UserCheck className="h-3.5 w-3.5" />
                    Returning customer
                    {existingCustomer.previous_due > 0 && (
                      <span className="text-destructive">
                        · previous due {formatCurrency(existingCustomer.previous_due)}
                      </span>
                    )}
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
                  Leave blank if the customer pays the full amount.
                </p>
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
                <span className="text-muted-foreground">VAT{taxRate > 0 ? ` (${taxRate}% default)` : ""}</span>
                <span>+{formatCurrency(vatTotal)}</span>
              </div>
              {previousDue > 0 && (
                <div className="flex justify-between font-medium text-destructive">
                  <span>Previous Due</span>
                  <span>+{formatCurrency(previousDue)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Total Amount</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount Paid</span>
                <span>{formatCurrency(paid)}</span>
              </div>
              {changeDue > 0 && (
                <div className="flex justify-between font-medium text-emerald-600 dark:text-emerald-400">
                  <span>Change to Return</span>
                  <span>{formatCurrency(changeDue)}</span>
                </div>
              )}
              <div
                className={`flex justify-between rounded-md px-2 py-1.5 text-base font-semibold ${
                  dueAmount > 0
                    ? "bg-destructive/10 text-destructive"
                    : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                <span>Due</span>
                <span>{formatCurrency(dueAmount)}</span>
              </div>
              {!customerReady && (items.length > 0 || previousDue > 0) && (
                <p className="text-xs text-muted-foreground">
                  Enter the customer&apos;s name and phone number to complete the sale.
                </p>
              )}
              {isDueOnlyCheckout && previousDue > 0 && (
                <p className="text-xs text-muted-foreground">
                  Cart is empty — this will record a payment against the customer&apos;s existing due only.
                </p>
              )}
              <Button className="mt-2 w-full" size="lg" onClick={handleCheckout} disabled={!canCheckout}>
                {createSale.isPending
                  ? "Processing..."
                  : isDueOnlyCheckout
                    ? "Generate Invoice"
                    : "Complete Sale"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
