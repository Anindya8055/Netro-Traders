"use client"

import * as React from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"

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
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  useCreatePettyCashTopUp,
  useDeletePettyCashTopUp,
  usePettyCashTopUps,
} from "@/hooks/use-petty-cash"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/format"
import type { PettyCashTopUp } from "@/types"

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function PettyCashDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [page, setPage] = React.useState(1)
  const { data, isLoading } = usePettyCashTopUps(page)
  const createTopUp = useCreatePettyCashTopUp()
  const deleteTopUp = useDeletePettyCashTopUp()

  const [amount, setAmount] = React.useState<number | undefined>()
  const [date, setDate] = React.useState(today())
  const [note, setNote] = React.useState("")
  const [deleteTarget, setDeleteTarget] = React.useState<PettyCashTopUp | null>(null)

  React.useEffect(() => {
    if (open) {
      setAmount(undefined)
      setDate(today())
      setNote("")
      setPage(1)
    }
  }, [open])

  async function handleSubmit() {
    if (!amount || amount <= 0) {
      toast.error("Enter an amount to add")
      return
    }
    try {
      await createTopUp.mutateAsync({ amount, date, note: note || undefined })
      toast.success("Added to Remaining Amount")
      setAmount(undefined)
      setNote("")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to add money"))
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteTopUp.mutateAsync(deleteTarget.id)
      toast.success("Top-up deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete top-up"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add to Remaining Amount</DialogTitle>
          <DialogDescription>
            Hand cash to petty cash (e.g. an advance for daily snacks). This leaves Cash in Hand now; expenses
            spent from it later won&apos;t be subtracted from Cash in Hand again.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount ?? ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setAmount(e.target.valueAsNumber || undefined)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Note</Label>
            <Input placeholder="e.g. Weekly snack advance for peon" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>

        <Button className="w-full" onClick={handleSubmit} disabled={createTopUp.isPending}>
          {createTopUp.isPending ? "Adding..." : "Add Money"}
        </Button>

        <div className="mt-2">
          <p className="mb-2 text-sm font-semibold">Top-up History</p>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (data?.items.length ?? 0) === 0 ? (
            <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              No top-ups recorded yet.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-muted-foreground">{formatDate(t.date)}</TableCell>
                      <TableCell className="max-w-40 truncate text-muted-foreground" title={t.note ?? ""}>
                        {t.note || "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(t.amount)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" title="Delete" onClick={() => setDeleteTarget(t)}>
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
        title="Delete top-up?"
        description={
          deleteTarget
            ? `${formatCurrency(deleteTarget.amount)} added on ${formatDate(deleteTarget.date)} will be removed from Remaining Amount.`
            : ""
        }
        confirmLabel="Delete"
        isLoading={deleteTopUp.isPending}
        onConfirm={confirmDelete}
      />
    </Dialog>
  )
}
