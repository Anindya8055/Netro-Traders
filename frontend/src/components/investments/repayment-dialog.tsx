"use client"

import * as React from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  useCreateInvestmentRepayment,
  useDeleteInvestmentRepayment,
  useInvestmentRepayments,
  type InvestmentRepaymentPayload,
} from "@/hooks/use-investments"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/format"
import type { Investment, InvestmentRepayment } from "@/types"

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function RepaymentDialog({
  open,
  onOpenChange,
  investment,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  investment: Investment | null
}) {
  const investmentId = investment?.id ?? null
  const { data, isLoading } = useInvestmentRepayments(investmentId)
  const createRepayment = useCreateInvestmentRepayment(investmentId)
  const deleteRepayment = useDeleteInvestmentRepayment(investmentId)

  const [type, setType] = React.useState<"principal" | "interest">("principal")
  const [amount, setAmount] = React.useState<number | undefined>()
  const [date, setDate] = React.useState(today())
  const [notes, setNotes] = React.useState("")
  const [deleteTarget, setDeleteTarget] = React.useState<InvestmentRepayment | null>(null)

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteRepayment.mutateAsync(deleteTarget.id)
      toast.success("Repayment deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete repayment"))
    }
  }

  React.useEffect(() => {
    if (open) {
      setType("principal")
      setAmount(undefined)
      setDate(today())
      setNotes("")
    }
  }, [open])

  const isBankLoan = investment?.type === "bank_loan"
  const isInvestor = investment?.type === "investor"
  const actionLabel = isInvestor ? "Withdraw" : "Repay"
  const outstandingPrincipal = data?.totals.outstanding_principal ?? investment?.amount ?? 0

  async function handleSubmit() {
    if (!investmentId) return
    if (!amount || amount <= 0) {
      toast.error("Enter an amount to repay")
      return
    }
    if (type === "principal" && amount > outstandingPrincipal) {
      toast.error(`Principal repayment cannot exceed the outstanding balance of ${formatCurrency(outstandingPrincipal)}`)
      return
    }
    const payload: InvestmentRepaymentPayload = {
      type,
      amount,
      repayment_date: date,
      notes: notes || undefined,
    }
    try {
      await createRepayment.mutateAsync(payload)
      toast.success(type === "principal" ? "Principal repayment recorded" : "Interest payment recorded")
      setAmount(undefined)
      setNotes("")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to record repayment"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {actionLabel} {investment?.source_name}
          </DialogTitle>
          <DialogDescription>
            {isBankLoan
              ? "Record a loan installment — principal, interest, or both."
              : "Record a payback to this investor."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Original Amount</p>
            <p className="font-medium">{formatCurrency(investment?.amount ?? 0)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Outstanding Principal</p>
            <p className="font-semibold text-destructive">{formatCurrency(outstandingPrincipal)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Repayment Type</Label>
            <Select
              items={[
                { value: "principal", label: "Principal" },
                { value: "interest", label: "Interest" },
              ]}
              value={type}
              onValueChange={(v) => setType((v as "principal" | "interest") ?? "principal")}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="principal">Principal</SelectItem>
                <SelectItem value="interest">Interest</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Amount</Label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount ?? ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setAmount(e.target.valueAsNumber || undefined)}
            />
            {type === "principal" && (
              <p className="text-xs text-muted-foreground">Max: {formatCurrency(outstandingPrincipal)}</p>
            )}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Notes</Label>
            <Input placeholder="Optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <Button className="w-full" onClick={handleSubmit} disabled={createRepayment.isPending}>
          {createRepayment.isPending ? "Recording..." : `Record ${actionLabel === "Withdraw" ? "Withdrawal" : "Payment"}`}
        </Button>

        <div className="mt-2">
          <p className="mb-2 text-sm font-semibold">Repayment History</p>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (data?.items.length ?? 0) === 0 ? (
            <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              No repayments recorded yet.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-muted-foreground">{formatDate(r.repayment_date)}</TableCell>
                      <TableCell>
                        <Badge variant={r.type === "principal" ? "secondary" : "outline"} className="capitalize">
                          {r.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(r.amount)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" title="Delete" onClick={() => setDeleteTarget(r)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </DialogContent>
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete repayment?"
        description={
          deleteTarget
            ? `${deleteTarget.type === "principal" ? "Principal" : "Interest"} payment of ${formatCurrency(deleteTarget.amount)} on ${formatDate(deleteTarget.repayment_date)} will be permanently removed.`
            : ""
        }
        confirmLabel="Delete"
        isLoading={deleteRepayment.isPending}
        onConfirm={confirmDelete}
      />
    </Dialog>
  )
}
