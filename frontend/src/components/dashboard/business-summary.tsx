"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowDownRight, ArrowUpRight, Banknote, HandCoins, Landmark, Receipt, TrendingUp, Wallet } from "lucide-react"

import { StatCard } from "@/components/shared/stat-card"
import { DateRangeFilter } from "@/components/reports/date-range-filter"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  PERIOD_DELTA_LABEL,
  PERIOD_PREFIX,
  SUMMARY_PERIODS,
  percentChange,
  useBusinessSummary,
  usePreviousBusinessSummary,
  type SummaryPeriod,
} from "@/hooks/use-business-summary"
import type { DateRange } from "@/hooks/use-reports"
import { formatCurrency } from "@/lib/format"
import { cn } from "@/lib/utils"

/**
 * The owner's daily record: how much sold, how much cash is on hand, what the
 * profit was and what he is still owed — for any window he picks.
 */
export function BusinessSummary() {
  const [period, setPeriod] = React.useState<SummaryPeriod>("today")
  const [custom, setCustom] = React.useState<DateRange>({})

  const { data, isLoading } = useBusinessSummary(period, custom)
  const { data: previous } = usePreviousBusinessSummary(period, custom)

  const prefix = PERIOD_PREFIX[period]
  const deltaLabel = PERIOD_DELTA_LABEL[period]
  // "Period Expense" (the shared PERIOD_PREFIX) doesn't read well here — this
  // card names the period explicitly, and a custom range is called out as a
  // date range rather than reusing the generic "Period" prefix.
  const expenseLabel = period === "custom" ? "Date Expense" : `${prefix} Expense`

  const salesDelta = data && previous ? percentChange(data.sales_grand_total, previous.sales_grand_total) : null
  const cashDelta = data && previous ? percentChange(data.cash_in_hand, previous.cash_in_hand) : null
  const profitDelta = data && previous ? percentChange(data.net_profit, previous.net_profit) : null

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SUMMARY_PERIODS.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={period === option.value ? "default" : "outline"}
              onClick={() => setPeriod(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        {period === "custom" && <DateRangeFilter range={custom} onChange={setCustom} />}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={`${prefix} Sales`}
          value={formatCurrency(data?.sales_grand_total ?? 0)}
          icon={Banknote}
          tone="success"
          size="hero"
          deltaPct={salesDelta ?? undefined}
          deltaLabel={deltaLabel}
          isLoading={isLoading}
        />
        <StatCard
          label="Cash in Hand"
          value={formatCurrency(data?.cash_in_hand ?? 0)}
          icon={Wallet}
          tone="gradient"
          size="hero"
          deltaPct={cashDelta ?? undefined}
          deltaLabel={deltaLabel}
          isLoading={isLoading}
        />
        <StatCard
          label={`${prefix} Profit`}
          value={formatCurrency(data?.net_profit ?? 0)}
          icon={TrendingUp}
          tone={(data?.net_profit ?? 0) >= 0 ? "success" : "danger"}
          size="hero"
          deltaPct={profitDelta ?? undefined}
          deltaLabel={deltaLabel}
          isLoading={isLoading}
        />
        <StatCard
          label={expenseLabel}
          value={formatCurrency(data?.expense_total ?? 0)}
          icon={Receipt}
          tone="danger"
          size="hero"
          isLoading={isLoading}
        />
        <StatCard
          label={`${prefix} Due Created`}
          value={formatCurrency(data?.period_due_created ?? 0)}
          icon={HandCoins}
          tone="warning"
          size="hero"
          isLoading={isLoading}
        />
        <Link href="/suppliers" className="block">
          <StatCard
            label="Suppliers Payable"
            value={formatCurrency(data?.total_supplier_due_outstanding ?? 0)}
            icon={Landmark}
            tone="danger"
            size="hero"
            isLoading={isLoading}
          />
        </Link>
      </div>

      {isLoading || !data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <CashFlowPanel
            cashIn={data.total_cash_in}
            cashOut={data.total_cash_out}
            netCash={data.net_cash}
            rowsIn={[
              // Due collection is deliberately absent: it is money taken against
              // earlier invoices and is already counted inside sales collections,
              // so listing it here would make the rows overshoot the total. It is
              // reported on its own in the Dues panel below.
              { label: "Sales collections", value: data.cash_from_sales },
              { label: "Investor equity", value: data.investor_cash },
              { label: "Bank loan", value: data.bank_loan_cash },
            ]}
            rowsOut={[
              { label: "Supplier payments", value: data.cash_to_suppliers },
              // Petty-cash-funded expenses are deliberately excluded here —
              // that cash already left as the top-up row below, so this is
              // only what was paid straight from the till.
              { label: "Expenses", value: data.cash_expense_total },
              { label: "Petty cash top-up", value: data.petty_cash_topup_total },
              { label: "Investment repayments", value: data.investment_repayments_total },
              { label: "Customer refunds", value: data.refunds_total },
            ]}
          />

          <ProfitWaterfall
            revenue={data.revenue}
            cogs={data.cost_of_goods_sold}
            grossProfit={data.gross_profit}
            expenses={data.expense_total}
            interest={data.interest_expense}
            netProfit={data.net_profit}
            grossMarginPct={data.gross_margin_pct}
            netMarginPct={data.net_margin_pct}
          />

          <Card className="shadow-sm">
            <CardContent className="space-y-3 p-4">
              <h3 className="text-sm font-semibold">Dues & Volume</h3>
              <MiniRow label="Total customer due (all time)" value={formatCurrency(data.total_customer_due_outstanding)} tone="danger" />
              <MiniRow label="Total payable (all time)" value={formatCurrency(data.total_supplier_due_outstanding)} tone="danger" href="/suppliers" />
              <MiniRow label={`Due created (${prefix.toLowerCase()})`} value={formatCurrency(data.period_due_created)} />
              <MiniRow label="Due collected" value={formatCurrency(data.due_collection)} tone="success" />
              <MiniRow label="Returns (goods value)" value={formatCurrency(data.returns_total)} tone="danger" />
              <div className="border-t border-border pt-3">
                <MiniRow label="Sales invoices" value={String(data.sales_count)} />
                <MiniRow label="Purchase invoices" value={String(data.purchases_count)} />
                <MiniRow label="Purchases total" value={formatCurrency(data.purchases_grand_total)} />
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  )
}

function MiniRow({
  label,
  value,
  tone,
  href,
}: {
  label: string
  value: string
  tone?: "success" | "danger"
  href?: string
}) {
  const row = (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 rounded-md py-0.5 text-sm",
        href && "-mx-2 px-2 transition-colors hover:bg-muted/60"
      )}
    >
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "money font-medium",
          tone === "success" && "text-[color:var(--profit)]",
          tone === "danger" && "text-destructive"
        )}
      >
        {value}
      </span>
    </div>
  )

  if (!href) return row

  return (
    <Link href={href} className="block">
      {row}
    </Link>
  )
}

function CashFlowPanel({
  cashIn,
  cashOut,
  netCash,
  rowsIn,
  rowsOut,
}: {
  cashIn: number
  cashOut: number
  netCash: number
  rowsIn: { label: string; value: number }[]
  rowsOut: { label: string; value: number }[]
}) {
  // Both bars are scaled against the larger side so the visual ratio is honest.
  const scale = Math.max(cashIn, cashOut, 1)

  return (
    <Card className="shadow-sm">
      <CardContent className="space-y-3 p-4">
        <h3 className="text-sm font-semibold">Cash In vs Cash Out</h3>

        <div className="space-y-2">
          <BarRow label="In" value={cashIn} widthPct={(cashIn / scale) * 100} positive />
          <BarRow label="Out" value={cashOut} widthPct={(cashOut / scale) * 100} positive={false} />
        </div>

        <div className="space-y-0.5 border-t border-border pt-3">
          {/* Only exact zeros are hidden. A negative component still counts towards
              the Total In/Out below, so dropping it would leave rows that no longer
              sum to their own total. formatCurrency carries the "-" itself, hence
              the prefix is only added for positives. */}
          {rowsIn
            .filter((row) => row.value !== 0)
            .map((row) => (
              <MiniRow
                key={row.label}
                label={row.label}
                value={`${row.value > 0 ? "+" : ""}${formatCurrency(row.value)}`}
                tone="success"
              />
            ))}
          {rowsOut
            .filter((row) => row.value !== 0)
            .map((row) => (
              <MiniRow
                key={row.label}
                label={row.label}
                value={`${row.value > 0 ? "-" : ""}${formatCurrency(row.value)}`}
                tone="danger"
              />
            ))}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3 text-base font-semibold">
          <span className="flex items-center gap-1.5">
            {netCash >= 0 ? (
              <ArrowUpRight className="h-4 w-4 text-[color:var(--profit)]" />
            ) : (
              <ArrowDownRight className="h-4 w-4 text-destructive" />
            )}
            Net Cash
          </span>
          <span
            className={cn(
              "money",
              netCash >= 0 ? "text-[color:var(--profit)]" : "text-destructive"
            )}
          >
            {formatCurrency(netCash)}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function BarRow({
  label,
  value,
  widthPct,
  positive,
}: {
  label: string
  value: number
  widthPct: number
  positive: boolean
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="money font-medium">{formatCurrency(value)}</span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", positive ? "bg-[color:var(--profit)]" : "bg-[color:var(--loss)]")}
          style={{ width: `${Math.max(Math.min(widthPct, 100), value > 0 ? 2 : 0)}%` }}
        />
      </div>
    </div>
  )
}

/**
 * Revenue → COGS → gross profit → expenses → net profit, drawn as a waterfall so
 * the owner can see where the money leaks out between the top and bottom line.
 */
function ProfitWaterfall({
  revenue,
  cogs,
  grossProfit,
  expenses,
  interest,
  netProfit,
  grossMarginPct,
  netMarginPct,
}: {
  revenue: number
  cogs: number
  grossProfit: number
  expenses: number
  interest: number
  netProfit: number
  grossMarginPct: number
  netMarginPct: number
}) {
  const scale = Math.max(revenue, 1)
  const steps: { label: string; value: number; kind: "total" | "subtract" | "subtotal" }[] = [
    { label: "Revenue", value: revenue, kind: "total" },
    { label: "Cost of goods sold", value: cogs, kind: "subtract" },
    { label: "Gross profit", value: grossProfit, kind: "subtotal" },
    { label: "Operating expenses", value: expenses, kind: "subtract" },
    ...(interest > 0 ? [{ label: "Loan interest", value: interest, kind: "subtract" as const }] : []),
    { label: "Net profit", value: netProfit, kind: "subtotal" as const },
  ]

  return (
    <Card className="shadow-sm">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold">Profit & Loss</h3>
          <p className="text-xs text-muted-foreground">
            {grossMarginPct.toFixed(1)}% gross · {netMarginPct.toFixed(1)}% net
          </p>
        </div>

        {revenue === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No sales recorded in this period</p>
        ) : (
          <div className="space-y-2.5">
            {steps.map((step) => {
              const width = Math.max(Math.min((Math.abs(step.value) / scale) * 100, 100), 2)
              const negative = step.kind === "subtract" || step.value < 0
              return (
                <div key={step.label}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className={cn(step.kind === "subtotal" ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {step.label}
                    </span>
                    <span className={cn("money font-medium", negative && "text-destructive")}>
                      {/* Deductions are stored positive and shown with a leading
                          minus; totals carry their own sign, which must survive —
                          a loss rendered as a positive number reads as a profit. */}
                      {step.kind === "subtract"
                        ? `-${formatCurrency(Math.abs(step.value))}`
                        : formatCurrency(step.value)}
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        step.kind === "subtract"
                          ? "bg-[color:var(--loss)]/70"
                          : step.value >= 0
                            ? "bg-[color:var(--profit)]"
                            : "bg-[color:var(--loss)]"
                      )}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
