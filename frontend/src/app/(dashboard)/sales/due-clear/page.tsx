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
import { useCustomers } from "@/hooks/use-customers"
import { useCreateSale } from "@/hooks/use-sales"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { Customer, PaymentMethod } from "@/types"

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
]

export default function DueClearPage() {
  const router = useRouter()
  const createSale = useCreateSale()

  const [query, setQuery] = React.useState("")
  const [debounced, setDebounced] = React.useState("")
  const [selected, setSelected] = React.useState<Customer | null>(null)
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("cash")
  const [amount, setAmount] = React.useState<number | undefined>()

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  const { data: matches, isFetching } = useCustomers(debounced.length >= 2 ? debounced : undefined)
  const dueCustomers = React.useMemo(
    () => (matches?.items ?? []).filter((c) => c.previous_due > 0),
    [matches]
  )

  function selectCustomer(customer: Customer) {
    setSelected(customer)
    setAmount(customer.previous_due)
    setQuery("")
  }

  function reset() {
    setSelected(null)
    setAmount(undefined)
    setQuery("")
  }

  const paymentAmount = amount ?? 0
  const isValidAmount = selected != null && paymentAmount > 0 && paymentAmount <= selected.previous_due
  const remainingAfter = selected ? Math.max(selected.previous_due - paymentAmount, 0) : 0

  async function handleSubmit() {
    if (!selected) return
    if (!isValidAmount) {
      toast.error(`Enter an amount between ${formatCurrency(0.01)} and ${formatCurrency(selected.previous_due)}`)
      return
    }
    try {
      const sale = await createSale.mutateAsync({
        customer_name: selected.name,
        customer_phone: selected.mobile,
        payment_method: paymentMethod,
        amount_paid: paymentAmount,
        items: [],
      })
      toast.success(`Due payment recorded — ${sale.invoice_no}`)
      router.push(`/sales/${sale.id}`)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to record due payment"))
    }
  }

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" render={<Link href="/sales" />}>
          <ArrowLeft className="h-4 w-4" />
          Back to Sales
        </Button>
      </div>

      <PageHeader
        title="Due Clear"
        description="Search a customer by phone number to record a payment against their outstanding due"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Find Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selected ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Search by phone number or name..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>

                {debounced.length >= 2 && (
                  <div className="rounded-lg border border-border">
                    {isFetching && (
                      <div className="px-3 py-3 text-sm text-muted-foreground">Searching...</div>
                    )}
                    {!isFetching && dueCustomers.length === 0 && (
                      <div className="px-3 py-3 text-sm text-muted-foreground">
                        No customer with an outstanding due matches &quot;{debounced}&quot;.
                      </div>
                    )}
                    {dueCustomers.map((customer) => (
                      <button
                        key={customer.id}
                        type="button"
                        onClick={() => selectCustomer(customer)}
                        className="flex w-full items-center justify-between border-b border-border px-3 py-2.5 text-left text-sm last:border-0 hover:bg-accent"
                      >
                        <div>
                          <p className="font-medium">{customer.name}</p>
                          <p className="text-xs text-muted-foreground">{customer.mobile}</p>
                        </div>
                        <span className="font-medium text-destructive">
                          {formatCurrency(customer.previous_due)}
                        </span>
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
                <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Current Outstanding Due: </span>
                  <span className="font-semibold text-destructive">{formatCurrency(selected.previous_due)}</span>
                </div>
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
              {selected && (
                <p className="text-xs text-muted-foreground">
                  Maximum: {formatCurrency(selected.previous_due)}
                </p>
              )}
            </div>

            {selected && (
              <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Current Due</span>
                  <span>{formatCurrency(selected.previous_due)}</span>
                </div>
                <div className="flex justify-between font-medium text-emerald-600 dark:text-emerald-400">
                  <span>Amount Paid</span>
                  <span>{formatCurrency(paymentAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-semibold">
                  <span>Remaining Due</span>
                  <span className={remainingAfter > 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"}>
                    {formatCurrency(remainingAfter)}
                  </span>
                </div>
              </div>
            )}

            <Button
              className="w-full"
              size="lg"
              onClick={handleSubmit}
              disabled={!isValidAmount || createSale.isPending}
            >
              <HandCoins className="h-4 w-4" />
              {createSale.isPending ? "Recording..." : "Generate Invoice"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
