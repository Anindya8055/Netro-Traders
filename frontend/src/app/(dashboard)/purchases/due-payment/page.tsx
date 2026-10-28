"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { toast } from "sonner"
import { ArrowLeft, Search, UserCheck, HandCoins } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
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
import { useSuppliers } from "@/hooks/use-suppliers"
import { useCreatePurchase } from "@/hooks/use-purchases"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { PaymentMethod, Supplier } from "@/types"

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
]

export default function PurchaseDuePaymentPage() {
  const router = useRouter()
  const createPurchase = useCreatePurchase()

  const [query, setQuery] = React.useState("")
  const [debounced, setDebounced] = React.useState("")
  const [selected, setSelected] = React.useState<Supplier | null>(null)
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("cash")
  const [amount, setAmount] = React.useState<number | undefined>()

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  const { data: matches, isFetching } = useSuppliers(debounced.length >= 2 ? debounced : undefined)
  // Every supplier is searchable here now, not just ones with an outstanding
  // due — a supplier with no due (or already in credit) can still receive
  // an advance.
  const supplierMatches = matches?.items ?? []

  function selectSupplier(supplier: Supplier) {
    setSelected(supplier)
    setAmount(supplier.previous_due > 0 ? supplier.previous_due : undefined)
    setQuery("")
  }

  function reset() {
    setSelected(null)
    setAmount(undefined)
    setQuery("")
  }

  const paymentAmount = amount ?? 0
  const isValidAmount = selected != null && paymentAmount > 0
  // Paying more than the current due doesn't get rejected — it pushes the
  // balance negative, i.e. into supplier credit, applied automatically
  // against their next purchase.
  const remainingAfter = selected ? selected.previous_due - paymentAmount : 0
  const isAdvance = selected != null && paymentAmount > Math.max(selected.previous_due, 0)

  async function handleSubmit() {
    if (!selected) return
    if (!isValidAmount) {
      toast.error("Enter an amount to pay")
      return
    }
    try {
      const purchase = await createPurchase.mutateAsync({
        supplier_id: selected.id,
        payment_method: paymentMethod,
        amount_paid: paymentAmount,
        items: [],
      })
      toast.success(isAdvance ? `Advance recorded — ${purchase.invoice_no}` : `Due payment recorded — ${purchase.invoice_no}`)
      router.push(`/purchases/${purchase.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to record payment"))
    }
  }

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" render={<Link href="/purchases" />}>
          <ArrowLeft className="h-4 w-4" />
          Back to Purchases
        </Button>
      </div>

      <PageHeader
        title="Pay Supplier"
        description="Search a supplier by name or phone number to pay down their due, or pay in advance"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Find Supplier</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selected ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Search by name or phone number..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>

                {debounced.length >= 2 && (
                  <div className="rounded-lg border border-border">
                    {isFetching && (
                      <div className="px-3 py-3 text-sm text-muted-foreground">Searching...</div>
                    )}
                    {!isFetching && supplierMatches.length === 0 && (
                      <div className="px-3 py-3 text-sm text-muted-foreground">
                        No supplier matches &quot;{debounced}&quot;.
                      </div>
                    )}
                    {supplierMatches.map((supplier) => (
                      <button
                        key={supplier.id}
                        type="button"
                        onClick={() => selectSupplier(supplier)}
                        className="flex w-full items-center justify-between border-b border-border px-3 py-2.5 text-left text-sm last:border-0 hover:bg-accent"
                      >
                        <div>
                          <p className="font-medium">{supplier.name}</p>
                          <p className="text-xs text-muted-foreground">{supplier.mobile}</p>
                        </div>
                        {supplier.previous_due > 0 ? (
                          <span className="font-medium text-destructive">{formatCurrency(supplier.previous_due)}</span>
                        ) : supplier.previous_due < 0 ? (
                          <span className="font-medium text-sky-600 dark:text-sky-400">
                            Credit {formatCurrency(Math.abs(supplier.previous_due))}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start justify-between rounded-lg border border-border bg-muted/30 p-3">
                  <div>
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      {selected.name}
                    </p>
                    <p className="text-sm text-muted-foreground">{selected.mobile}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={reset}>
                    Change
                  </Button>
                </div>
                {selected.previous_due > 0 ? (
                  <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm">
                    <span className="text-muted-foreground">Current Outstanding Due: </span>
                    <span className="font-semibold text-destructive">{formatCurrency(selected.previous_due)}</span>
                  </div>
                ) : selected.previous_due < 0 ? (
                  <div className="rounded-lg bg-sky-500/10 px-3 py-2 text-sm">
                    <span className="text-muted-foreground">Current Credit: </span>
                    <span className="font-semibold text-sky-600 dark:text-sky-400">
                      {formatCurrency(Math.abs(selected.previous_due))}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                    No outstanding due — any amount paid here is recorded as an advance.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Payment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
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
              <Label>Amount to Pay</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                disabled={!selected}
                value={amount ?? ""}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setAmount(e.target.valueAsNumber || undefined)}
              />
              {selected && selected.previous_due > 0 && (
                <p className="text-xs text-muted-foreground">
                  Due: {formatCurrency(selected.previous_due)} — paying more than this is recorded as an advance.
                </p>
              )}
            </div>

            {selected && (
              <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{selected.previous_due < 0 ? "Current Credit" : "Current Due"}</span>
                  <span>{formatCurrency(Math.abs(selected.previous_due))}</span>
                </div>
                <div className="flex justify-between font-medium text-emerald-600 dark:text-emerald-400">
                  <span>Amount Paid</span>
                  <span>{formatCurrency(paymentAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-semibold">
                  <span>{remainingAfter < 0 ? "Resulting Credit" : "Remaining Due"}</span>
                  <span className={remainingAfter > 0 ? "text-destructive" : remainingAfter < 0 ? "text-sky-600 dark:text-sky-400" : "text-emerald-600 dark:text-emerald-400"}>
                    {formatCurrency(Math.abs(remainingAfter))}
                  </span>
                </div>
              </div>
            )}

            <Button
              className="w-full"
              size="lg"
              onClick={handleSubmit}
              disabled={!isValidAmount || createPurchase.isPending}
            >
              <HandCoins className="h-4 w-4" />
              {createPurchase.isPending ? "Recording..." : "Generate Invoice"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
