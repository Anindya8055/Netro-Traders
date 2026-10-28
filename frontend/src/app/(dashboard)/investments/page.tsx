"use client"

import * as React from "react"
import Link from "next/link"
import { Plus, TrendingUp, Landmark, Wallet, Pencil, Trash2, HandCoins } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { StatCard } from "@/components/shared/stat-card"
import { EmptyState } from "@/components/shared/empty-state"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { InvestmentFormDialog, INVESTMENT_TYPE_LABELS } from "@/components/investments/investment-form-dialog"
import { RepaymentDialog } from "@/components/investments/repayment-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/hooks/use-auth"
import { useInvestments, useDeleteInvestment, type InvestmentFilters } from "@/hooks/use-investments"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/format"
import type { Investment } from "@/types"

export default function InvestmentsPage() {
  return (
    <RequireRole roles={["admin", "manager"]}>
      <InvestmentsContent />
    </RequireRole>
  )
}

function InvestmentsContent() {
  const { hasRole } = useAuth()
  const canManage = hasRole("admin")

  const [typeFilter, setTypeFilter] = React.useState<string>("all")
  const [dateFrom, setDateFrom] = React.useState("")
  const [dateTo, setDateTo] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Investment | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<Investment | null>(null)
  const [repaying, setRepaying] = React.useState<Investment | null>(null)

  const filters: InvestmentFilters = {
    page,
    page_size: 15,
    ...(typeFilter !== "all" && { type: typeFilter }),
    ...(dateFrom && { date_from: dateFrom }),
    ...(dateTo && { date_to: dateTo }),
  }
  const { data, isLoading } = useInvestments(filters)
  const deleteInvestment = useDeleteInvestment()

  React.useEffect(() => setPage(1), [typeFilter, dateFrom, dateTo])

  function openAdd() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(investment: Investment) {
    setEditing(investment)
    setFormOpen(true)
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteInvestment.mutateAsync(deleteTarget.id)
      toast.success("Investment deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete investment"))
    }
  }

  return (
    <div>
      <PageHeader
        title="Investment"
        description="Track money invested by investors, loans taken from banks, and other capital transactions"
        actions={
          canManage && (
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" />
              Add Investment
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Type</Label>
          <Select
            items={[
              { value: "all", label: "All Types" },
              { value: "investor", label: "Investor" },
              { value: "bank_loan", label: "Bank Loan" },
              { value: "others", label: "Others" },
            ]}
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v ?? "all")}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="investor">Investor</SelectItem>
              <SelectItem value="bank_loan">Bank Loan</SelectItem>
              <SelectItem value="others">Others</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">From</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">To</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        {(dateFrom || dateTo || typeFilter !== "all") && (
          <Button
            variant="outline"
            onClick={() => {
              setDateFrom("")
              setDateTo("")
              setTypeFilter("all")
            }}
          >
            Clear
          </Button>
        )}
      </div>

      <Card className="shadow-sm">
        <CardContent>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatCard label="Entries" value={String(data?.totals.count ?? 0)} icon={Wallet} isLoading={isLoading} />
            <StatCard
              label="Total Raised"
              value={formatCurrency(data?.totals.total_amount ?? 0)}
              icon={Wallet}
              isLoading={isLoading}
            />
            <StatCard
              label="From Investors"
              value={formatCurrency(data?.totals.total_investor ?? 0)}
              icon={TrendingUp}
              tone="success"
              isLoading={isLoading}
            />
            <StatCard
              label="Bank Loans"
              value={formatCurrency(data?.totals.total_bank_loan ?? 0)}
              icon={Landmark}
              tone="danger"
              isLoading={isLoading}
            />
            <StatCard
              label="Others"
              value={formatCurrency(data?.totals.total_others ?? 0)}
              icon={Wallet}
              isLoading={isLoading}
            />
          </div>

          {isLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="hidden xl:table-cell">Interest Rate</TableHead>
                    <TableHead className="hidden xl:table-cell">Loan Type</TableHead>
                    <TableHead className="hidden xl:table-cell">Notes</TableHead>
                    <TableHead className="hidden xl:table-cell">Recorded By</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    {canManage && <TableHead className="w-44 text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((investment) => (
                    <TableRow key={investment.id}>
                      <TableCell className="text-muted-foreground">{formatDate(investment.investment_date)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            investment.type === "investor"
                              ? "outline"
                              : investment.type === "bank_loan"
                                ? "secondary"
                                : "default"
                          }
                        >
                          {INVESTMENT_TYPE_LABELS[investment.type]}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        {investment.investor_id ? (
                          <Link
                            href={`/investors/${investment.investor_id}`}
                            className="text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {investment.source_name}
                          </Link>
                        ) : (
                          investment.source_name
                        )}
                        {investment.investor_phone && (
                          <p className="text-xs text-muted-foreground">{investment.investor_phone}</p>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground xl:table-cell">
                        {investment.interest_rate !== null ? `${investment.interest_rate}%` : "—"}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground xl:table-cell">
                        {investment.loan_type ?? "—"}
                      </TableCell>
                      <TableCell
                        className="hidden max-w-xs truncate text-muted-foreground xl:table-cell"
                        title={investment.notes ?? ""}
                      >
                        {investment.notes || "—"}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground xl:table-cell">{investment.created_by}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(investment.amount)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {investment.outstanding_principal !== undefined
                          ? formatCurrency(investment.outstanding_principal)
                          : "—"}
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" onClick={() => setRepaying(investment)}>
                              <HandCoins className="h-4 w-4" />
                              {investment.type === "investor" ? "Withdraw" : "Repay"}
                            </Button>
                            <Button variant="ghost" size="icon" title="Edit" onClick={() => openEdit(investment)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" title="Delete" onClick={() => setDeleteTarget(investment)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={canManage ? 10 : 9}>
                        <EmptyState
                          icon={Wallet}
                          title="No investments found"
                          description="No investor contributions or bank loans recorded yet."
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <PaginationFooter meta={data?.meta} onPageChange={setPage} />
      </Card>

      {canManage && (
        <>
          <InvestmentFormDialog open={formOpen} onOpenChange={setFormOpen} investment={editing} />
          <RepaymentDialog open={!!repaying} onOpenChange={(open) => !open && setRepaying(null)} investment={repaying} />
          <ConfirmDialog
            open={!!deleteTarget}
            onOpenChange={(open) => !open && setDeleteTarget(null)}
            title="Delete investment?"
            description={`"${deleteTarget?.source_name}" — ${deleteTarget ? formatCurrency(deleteTarget.amount) : ""} will be permanently removed.`}
            confirmLabel="Delete"
            isLoading={deleteInvestment.isPending}
            onConfirm={confirmDelete}
          />
        </>
      )}
    </div>
  )
}
