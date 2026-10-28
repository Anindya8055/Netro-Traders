"use client"

import * as React from "react"
import { Plus, Receipt, Coins, Pencil, Trash2, PiggyBank, Wallet } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { StatCard } from "@/components/shared/stat-card"
import { EmptyState } from "@/components/shared/empty-state"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { ExpenseFormDialog, type ExpensePeriod } from "@/components/expenses/expense-form-dialog"
import { PettyCashDialog } from "@/components/expenses/petty-cash-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/hooks/use-auth"
import { useExpenses, useDeleteExpense, type ExpenseFilters } from "@/hooks/use-expenses"
import { usePettyCashBalance } from "@/hooks/use-petty-cash"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/format"
import type { Expense } from "@/types"

function RemainingAmountCard() {
  const { data: balance, isLoading } = usePettyCashBalance()
  return (
    <StatCard
      label="Remaining Amount"
      value={formatCurrency(balance ?? 0)}
      icon={PiggyBank}
      tone={(balance ?? 0) < 0 ? "danger" : "success"}
      isLoading={isLoading}
    />
  )
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function monthRange(monthStr: string): { date_from: string; date_to: string } {
  const [year, month] = monthStr.split("-").map(Number)
  const date_from = `${monthStr}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const date_to = `${monthStr}-${String(lastDay).padStart(2, "0")}`
  return { date_from, date_to }
}

function yearRange(year: string): { date_from: string; date_to: string } {
  return { date_from: `${year}-01-01`, date_to: `${year}-12-31` }
}

function monthLabel(monthStr: string): string {
  const [year, month] = monthStr.split("-").map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })
}

export default function ExpensesPage() {
  return (
    <RequireRole roles={["admin", "manager"]}>
      <ExpensesContent />
    </RequireRole>
  )
}

function ExpensesContent() {
  const { hasRole } = useAuth()
  const canManage = hasRole("admin")

  const [activePeriod, setActivePeriod] = React.useState<ExpensePeriod>("daily")
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Expense | null>(null)
  const [pettyCashOpen, setPettyCashOpen] = React.useState(false)

  function openAdd(period: ExpensePeriod) {
    setActivePeriod(period)
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(expense: Expense) {
    setActivePeriod(expense.period_type)
    setEditing(expense)
    setFormOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="Expense"
        description="Track daily, monthly and yearly business expenses"
        actions={
          <Button variant="outline" onClick={() => setPettyCashOpen(true)}>
            <Wallet className="h-4 w-4" />
            Add to Remaining Amount
          </Button>
        }
      />

      <Tabs defaultValue="daily">
        <TabsList>
          <TabsTrigger value="daily">Daily Expense</TabsTrigger>
          <TabsTrigger value="monthly">Monthly Expense</TabsTrigger>
          <TabsTrigger value="yearly">Yearly Expense</TabsTrigger>
        </TabsList>

        <TabsContent value="daily">
          <DailyExpenseTab canManage={canManage} onAdd={() => openAdd("daily")} onEdit={openEdit} />
        </TabsContent>
        <TabsContent value="monthly">
          <MonthlyExpenseTab canManage={canManage} onAdd={() => openAdd("monthly")} onEdit={openEdit} />
        </TabsContent>
        <TabsContent value="yearly">
          <YearlyExpenseTab canManage={canManage} onAdd={() => openAdd("yearly")} onEdit={openEdit} />
        </TabsContent>
      </Tabs>

      {canManage && (
        <>
          <ExpenseFormDialog open={formOpen} onOpenChange={setFormOpen} expense={editing} period={activePeriod} />
          <PettyCashDialog open={pettyCashOpen} onOpenChange={setPettyCashOpen} />
        </>
      )}
    </div>
  )
}

function AddExpenseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button onClick={onClick}>
      <Plus className="h-4 w-4" />
      {label}
    </Button>
  )
}

function ExpenseRow({
  expense,
  canManage,
  onEdit,
  onDelete,
}: {
  expense: Expense
  canManage: boolean
  onEdit: (e: Expense) => void
  onDelete: (e: Expense) => void
}) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">{formatDate(expense.expense_date)}</TableCell>
      <TableCell className="font-medium">
        {expense.category}
        {expense.funded_by_petty_cash && (
          <Badge variant="outline" className="ml-2 text-sky-600 dark:text-sky-400">
            Petty Cash
          </Badge>
        )}
      </TableCell>
      <TableCell className="max-w-xs truncate text-muted-foreground" title={expense.notes ?? ""}>
        {expense.notes || "—"}
      </TableCell>
      <TableCell className="text-muted-foreground">{expense.created_by}</TableCell>
      <TableCell className="text-right font-medium">{formatCurrency(expense.amount)}</TableCell>
      {canManage && (
        <TableCell>
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon" onClick={() => onEdit(expense)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => onDelete(expense)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}

function RollupRow({ label, amount, canManage }: { label: string; amount: number; canManage: boolean }) {
  return (
    <TableRow className="bg-muted/30">
      <TableCell colSpan={2} className="font-semibold text-foreground">
        {label}
      </TableCell>
      <TableCell className="text-muted-foreground" colSpan={2}>
        Rolled up from smaller-period entries
      </TableCell>
      <TableCell className="text-right font-semibold">{formatCurrency(amount)}</TableCell>
      {canManage && <TableCell />}
    </TableRow>
  )
}

function DailyExpenseTab({
  canManage,
  onAdd,
  onEdit,
}: {
  canManage: boolean
  onAdd: () => void
  onEdit: (e: Expense) => void
}) {
  const [dateFrom, setDateFrom] = React.useState(today())
  const [dateTo, setDateTo] = React.useState(today())
  const [page, setPage] = React.useState(1)
  const filters: ExpenseFilters = { date_from: dateFrom, date_to: dateTo, period_type: "daily", page, page_size: 15 }
  const { data, isLoading } = useExpenses(filters)
  const deleteExpense = useDeleteExpense()
  const [deleteTarget, setDeleteTarget] = React.useState<Expense | null>(null)

  React.useEffect(() => setPage(1), [dateFrom, dateTo])

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteExpense.mutateAsync(deleteTarget.id)
      toast.success("Expense deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete expense"))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">From</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">To</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <Button variant="outline" onClick={() => { setDateFrom(today()); setDateTo(today()) }}>
            Today
          </Button>
        </div>
        {canManage && <AddExpenseButton label="Add Daily Expense" onClick={onAdd} />}
      </div>

      <Card className="shadow-sm">
        <CardContent>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <RemainingAmountCard />
            <StatCard label="Entries" value={String(data?.totals.count ?? 0)} icon={Receipt} isLoading={isLoading} />
            <StatCard
              label="Total Expense"
              value={formatCurrency(data?.totals.total_amount ?? 0)}
              icon={Coins}
              tone="danger"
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
                    <TableHead>Category</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Recorded By</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    {canManage && <TableHead className="w-20 text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((expense) => (
                    <ExpenseRow
                      key={expense.id}
                      expense={expense}
                      canManage={canManage}
                      onEdit={onEdit}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={canManage ? 6 : 5}>
                        <EmptyState icon={Receipt} title="No expenses found" description="No expenses recorded for this date range." />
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
        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Delete expense?"
          description={`"${deleteTarget?.category}" — ${deleteTarget ? formatCurrency(deleteTarget.amount) : ""} will be permanently removed.`}
          confirmLabel="Delete"
          isLoading={deleteExpense.isPending}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}

function MonthlyExpenseTab({
  canManage,
  onAdd,
  onEdit,
}: {
  canManage: boolean
  onAdd: () => void
  onEdit: (e: Expense) => void
}) {
  const [month, setMonth] = React.useState(today().slice(0, 7))
  const range = monthRange(month)

  const { data: monthlyData, isLoading: monthlyLoading } = useExpenses({
    ...range,
    period_type: "monthly",
    page_size: 200,
  })
  const { data: dailyData, isLoading: dailyLoading } = useExpenses({
    ...range,
    period_type: "daily",
    page_size: 1000,
  })
  const deleteExpense = useDeleteExpense()
  const [deleteTarget, setDeleteTarget] = React.useState<Expense | null>(null)
  const isLoading = monthlyLoading || dailyLoading

  const dailyRollups = React.useMemo(() => {
    const byDate = new Map<string, number>()
    for (const e of dailyData?.items ?? []) {
      byDate.set(e.expense_date, (byDate.get(e.expense_date) ?? 0) + e.amount)
    }
    return [...byDate.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, amount]) => ({ date, amount }))
  }, [dailyData])

  const monthlyRows = monthlyData?.items ?? []
  const dailyTotal = dailyRollups.reduce((sum, r) => sum + r.amount, 0)
  const monthlyTotal = monthlyRows.reduce((sum, r) => sum + r.amount, 0)
  const grandTotal = dailyTotal + monthlyTotal
  const entryCount = monthlyRows.length + dailyRollups.length

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteExpense.mutateAsync(deleteTarget.id)
      toast.success("Expense deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete expense"))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Month</Label>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        {canManage && <AddExpenseButton label="Add Monthly Expense" onClick={onAdd} />}
      </div>

      <Card className="shadow-sm">
        <CardContent>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <RemainingAmountCard />
            <StatCard label="Entries" value={String(entryCount)} icon={Receipt} isLoading={isLoading} />
            <StatCard label="Total Expense" value={formatCurrency(grandTotal)} icon={Coins} tone="danger" isLoading={isLoading} />
          </div>

          {isLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Recorded By</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    {canManage && <TableHead className="w-20 text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyRows.map((expense) => (
                    <ExpenseRow
                      key={expense.id}
                      expense={expense}
                      canManage={canManage}
                      onEdit={onEdit}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                  {dailyRollups.map((r) => (
                    <RollupRow
                      key={r.date}
                      label={`Total Expense — ${formatDate(r.date)}`}
                      amount={r.amount}
                      canManage={canManage}
                    />
                  ))}
                  {entryCount === 0 && (
                    <TableRow>
                      <TableCell colSpan={canManage ? 6 : 5}>
                        <EmptyState
                          icon={Receipt}
                          title="No expenses found"
                          description="No expenses recorded for this month — e.g. employee salary, current bill, apartment bill."
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {canManage && (
        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Delete expense?"
          description={`"${deleteTarget?.category}" — ${deleteTarget ? formatCurrency(deleteTarget.amount) : ""} will be permanently removed.`}
          confirmLabel="Delete"
          isLoading={deleteExpense.isPending}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}

function YearlyExpenseTab({
  canManage,
  onAdd,
  onEdit,
}: {
  canManage: boolean
  onAdd: () => void
  onEdit: (e: Expense) => void
}) {
  const [year, setYear] = React.useState(String(new Date().getFullYear()))
  const range = yearRange(year)

  const { data: yearlyData, isLoading: yearlyLoading } = useExpenses({
    ...range,
    period_type: "yearly",
    page_size: 200,
  })
  const { data: monthlyData, isLoading: monthlyLoading } = useExpenses({ ...range, period_type: "monthly", page_size: 1000 })
  const { data: dailyData, isLoading: dailyLoading } = useExpenses({ ...range, period_type: "daily", page_size: 3000 })
  const deleteExpense = useDeleteExpense()
  const [deleteTarget, setDeleteTarget] = React.useState<Expense | null>(null)
  const isLoading = yearlyLoading || monthlyLoading || dailyLoading

  const monthlyRollups = React.useMemo(() => {
    const byMonth = new Map<string, number>()
    for (const e of [...(monthlyData?.items ?? []), ...(dailyData?.items ?? [])]) {
      const key = e.expense_date.slice(0, 7)
      byMonth.set(key, (byMonth.get(key) ?? 0) + e.amount)
    }
    return [...byMonth.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, amount]) => ({ month, amount }))
  }, [monthlyData, dailyData])

  const yearlyRows = yearlyData?.items ?? []
  const rollupTotal = monthlyRollups.reduce((sum, r) => sum + r.amount, 0)
  const yearlyTotal = yearlyRows.reduce((sum, r) => sum + r.amount, 0)
  const grandTotal = rollupTotal + yearlyTotal
  const entryCount = yearlyRows.length + monthlyRollups.length

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteExpense.mutateAsync(deleteTarget.id)
      toast.success("Expense deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete expense"))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Year</Label>
          <Input type="number" className="w-32" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        {canManage && <AddExpenseButton label="Add Yearly Expense" onClick={onAdd} />}
      </div>

      <Card className="shadow-sm">
        <CardContent>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <RemainingAmountCard />
            <StatCard label="Entries" value={String(entryCount)} icon={Receipt} isLoading={isLoading} />
            <StatCard label="Total Expense" value={formatCurrency(grandTotal)} icon={Coins} tone="danger" isLoading={isLoading} />
          </div>

          {isLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Recorded By</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    {canManage && <TableHead className="w-20 text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {yearlyRows.map((expense) => (
                    <ExpenseRow
                      key={expense.id}
                      expense={expense}
                      canManage={canManage}
                      onEdit={onEdit}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                  {monthlyRollups.map((r) => (
                    <RollupRow
                      key={r.month}
                      label={`Total Expense — ${monthLabel(r.month)}`}
                      amount={r.amount}
                      canManage={canManage}
                    />
                  ))}
                  {entryCount === 0 && (
                    <TableRow>
                      <TableCell colSpan={canManage ? 6 : 5}>
                        <EmptyState icon={Receipt} title="No expenses found" description="No expenses recorded for this year." />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {canManage && (
        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Delete expense?"
          description={`"${deleteTarget?.category}" — ${deleteTarget ? formatCurrency(deleteTarget.amount) : ""} will be permanently removed.`}
          confirmLabel="Delete"
          isLoading={deleteExpense.isPending}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}
