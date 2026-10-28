"use client"

import * as React from "react"
import Link from "next/link"

import { Printer, Download } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { StockBadge } from "@/components/shared/stock-badge"
import { DateRangeFilter } from "@/components/reports/date-range-filter"
import { ExportCsvButton } from "@/components/reports/export-csv-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  useCustomersReport,
  useInventoryReport,
  usePurchasesReport,
  useProfitReport,
  useRecordsReport,
  useSalesReport,
  useSuppliersReport,
  type DateRange,
} from "@/hooks/use-reports"
import { useSettings } from "@/hooks/use-settings"
import { API_URL } from "@/lib/api"
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format"
import type { StockStatus } from "@/types"

export default function ReportsPage() {
  return (
    <RequireRole roles={["admin", "manager"]}>
      <ReportsContent />
    </RequireRole>
  )
}

function ReportsContent() {
  const [range, setRange] = React.useState<DateRange>({})

  return (
    <div>
      <PageHeader title="Reports" description="Sales, purchases, inventory and profitability at a glance" />

      <Tabs defaultValue="sales">
        <TabsList className="flex-wrap">
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="profit">Profit</TabsTrigger>
          <TabsTrigger value="records">Records</TabsTrigger>
        </TabsList>

        <TabsContent value="sales">
          <SalesReportTab range={range} onRangeChange={setRange} />
        </TabsContent>
        <TabsContent value="purchases">
          <PurchasesReportTab range={range} onRangeChange={setRange} />
        </TabsContent>
        <TabsContent value="inventory">
          <InventoryReportTab />
        </TabsContent>
        <TabsContent value="suppliers">
          <SuppliersReportTab />
        </TabsContent>
        <TabsContent value="customers">
          <CustomersReportTab />
        </TabsContent>
        <TabsContent value="profit">
          <ProfitReportTab range={range} onRangeChange={setRange} />
        </TabsContent>
        <TabsContent value="records">
          <RecordsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function SalesReportTab({ range, onRangeChange }: { range: DateRange; onRangeChange: (r: DateRange) => void }) {
  const { data, isLoading } = useSalesReport(range)

  return (
    <Card className="shadow-sm">
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <DateRangeFilter range={range} onChange={onRangeChange} />
          <ExportCsvButton type="sales" />
        </div>

        {data && (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <SummaryStat label="Invoices" value={formatNumber(data.totals.count)} />
            <SummaryStat label="Subtotal" value={formatCurrency(data.totals.subtotal)} />
            <SummaryStat label="Discount" value={formatCurrency(data.totals.discount_total)} />
            <SummaryStat label="Total Due" value={formatCurrency(data.totals.customers_live_outstanding_due)} />
            <SummaryStat label="Grand Total" value={formatCurrency(data.totals.grand_total)} />
          </div>
        )}

        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.items.map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell className="font-medium">
                      <Link href={`/sales/${sale.id}`} className="text-blue-600 hover:underline dark:text-blue-400">
                        {sale.invoice_no}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {sale.customer}
                      {sale.is_due_payment && (
                        <Badge variant="outline" className="ml-2 text-[color:var(--profit)]">
                          Due Payment
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(sale.created_at)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(sale.grand_total)}</TableCell>
                    <TableCell className="text-right">
                      {sale.amount_due > 0 ? (
                        <Badge variant="destructive">{formatCurrency(sale.amount_due)}</Badge>
                      ) : (
                        <span className="text-muted-foreground">{formatCurrency(0)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">{sale.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data?.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      No sales in this period
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PurchasesReportTab({ range, onRangeChange }: { range: DateRange; onRangeChange: (r: DateRange) => void }) {
  const { data, isLoading } = usePurchasesReport(range)

  return (
    <Card className="shadow-sm">
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <DateRangeFilter range={range} onChange={onRangeChange} />
          <ExportCsvButton type="purchases" />
        </div>

        {data && (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <SummaryStat label="Invoices" value={formatNumber(data.totals.count)} />
            <SummaryStat label="Subtotal" value={formatCurrency(data.totals.subtotal)} />
            <SummaryStat label="Discount" value={formatCurrency(data.totals.discount_total)} />
            <SummaryStat label="Total Due" value={formatCurrency(data.totals.suppliers_live_outstanding_due)} />
            <SummaryStat label="Grand Total" value={formatCurrency(data.totals.grand_total)} />
          </div>
        )}

        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Due</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.items.map((purchase) => (
                  <TableRow key={purchase.id}>
                    <TableCell className="font-medium">
                      <Link href={`/purchases/${purchase.id}`} className="text-blue-600 hover:underline dark:text-blue-400">
                        {purchase.invoice_no}
                      </Link>
                    </TableCell>
                    <TableCell>{purchase.supplier}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(purchase.created_at)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(purchase.grand_total)}</TableCell>
                    <TableCell className="text-right">
                      {purchase.amount_due > 0 ? (
                        <Badge variant="destructive">{formatCurrency(purchase.amount_due)}</Badge>
                      ) : (
                        <span className="text-muted-foreground">{formatCurrency(0)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">{purchase.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data?.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      No purchases in this period
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function InventoryReportTab() {
  const { data, isLoading } = useInventoryReport()

  return (
    <Card className="shadow-sm">
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          {data && <SummaryStat label="Total Stock Value" value={formatCurrency(data.totals.total_stock_value)} />}
          <ExportCsvButton type="inventory" />
        </div>

        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                  <TableHead className="text-right">Minimum</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-muted-foreground">{item.sku}</TableCell>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-muted-foreground">{item.category}</TableCell>
                    <TableCell className="text-right">{formatNumber(item.current_stock)}</TableCell>
                    <TableCell className="text-right">{formatNumber(item.minimum_stock)}</TableCell>
                    <TableCell>
                      <StockBadge status={item.stock_status as StockStatus} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function SuppliersReportTab() {
  const { data, isLoading } = useSuppliersReport()

  return (
    <Card className="shadow-sm">
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="text-right">Purchases</TableHead>
                  <TableHead className="text-right">Total Purchased</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.map((row) => (
                  <TableRow key={row.supplier_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right">{formatNumber(row.purchase_count ?? 0)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(row.total_purchased)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function CustomersReportTab() {
  const { data, isLoading } = useCustomersReport()

  return (
    <Card className="shadow-sm">
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Total Purchased</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.map((row) => (
                  <TableRow key={row.customer_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right">{formatNumber(row.sale_count ?? 0)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(row.total_purchased)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ProfitReportTab({ range, onRangeChange }: { range: DateRange; onRangeChange: (r: DateRange) => void }) {
  const { data, isLoading } = useProfitReport(range)

  return (
    <Card className="shadow-sm">
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <DateRangeFilter range={range} onChange={onRangeChange} />
          {data && <SummaryStat label="Total Profit" value={formatCurrency(data.totals.total_profit)} />}
        </div>

        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Qty Sold</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.items.map((row) => (
                  <TableRow key={row.product_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right">{formatNumber(row.quantity_sold)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(row.revenue)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(row.cost)}</TableCell>
                    <TableCell className={`text-right font-medium ${row.profit >= 0 ? "text-[color:var(--profit)]" : "text-destructive"}`}>
                      {formatCurrency(row.profit)}
                    </TableCell>
                  </TableRow>
                ))}
                {data?.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      No sales in this period
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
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

// Cash reconciliation: what came in from customers and investors/lenders
// minus what went out to suppliers and expenses. Computed server-side via
// /reports/records so the on-screen numbers and the downloadable PDF always
// agree exactly.
function RecordSummary({ range, title }: { range: DateRange; title: string }) {
  const { data, isLoading } = useRecordsReport(range)
  const { data: settings } = useSettings()

  const pdfParams = new URLSearchParams({ title, ...(range.date_from && { date_from: range.date_from }), ...(range.date_to && { date_to: range.date_to }) })
  const pdfUrl = `${API_URL}/reports/records/pdf?${pdfParams.toString()}`

  return (
    <Card className="shadow-sm print:border-none print:shadow-none">
      <CardContent className="space-y-4 p-6 print:p-0">
        <div className="flex items-center justify-between print:hidden">
          <h2 className="text-base font-semibold">{title}</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" render={<a href={pdfUrl} target="_blank" rel="noopener noreferrer" />}>
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print
            </Button>
          </div>
        </div>
        <div className="hidden print:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt={settings?.shop_name ?? "Netro Traders"} className="h-10 w-auto" />
          <p className="mt-2 text-center text-lg font-semibold">{title}</p>
        </div>

        {isLoading || !data ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <>
            {/* Headline figures: what the owner actually wants at a glance. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <HeroStat
                label="Net Profit"
                value={formatCurrency(data.net_profit)}
                positive={data.net_profit >= 0}
                hint={`${data.net_margin_pct.toFixed(1)}% net margin`}
              />
              <HeroStat
                label="Net Cash Movement"
                value={formatCurrency(data.net_cash)}
                positive={data.net_cash >= 0}
                hint="Includes investment & loans"
              />
            </div>

            {/* Two-sided cash flow */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FlowPanel
                title="Incoming Cash Flow"
                rows={[
                  { label: "Sales collections", value: data.cash_from_sales, sign: "+" },
                  ...(data.investor_cash > 0
                    ? [{ label: "Investor equity", value: data.investor_cash, sign: "+" as const }]
                    : []),
                  ...(data.bank_loan_cash > 0
                    ? [{ label: "Bank loan received", value: data.bank_loan_cash, sign: "+" as const }]
                    : []),
                ]}
                totalLabel="Total In"
                totalValue={data.total_cash_in}
                totalPositive
              />
              <FlowPanel
                title="Outgoing Cash Flow"
                rows={[
                  { label: "Supplier payments", value: data.cash_to_suppliers, sign: "-" },
                  { label: "Expenses paid", value: data.expense_total, sign: "-" },
                  ...(data.investment_repayments_total > 0
                    ? [{ label: "Investment repayments", value: data.investment_repayments_total, sign: "-" as const }]
                    : []),
                  ...(data.refunds_total > 0
                    ? [{ label: "Customer refunds", value: data.refunds_total, sign: "-" as const }]
                    : []),
                ]}
                totalLabel="Total Out"
                totalValue={data.total_cash_out}
                totalPositive={false}
              />
            </div>

            {/* Profit & loss — financing deliberately excluded */}
            <FlowPanel
              title="Profit & Loss"
              rows={[
                { label: "Revenue (goods sold)", value: data.revenue, sign: "+" },
                { label: "Cost of goods sold", value: data.cost_of_goods_sold, sign: "-" },
                { label: "Operating expenses", value: data.expense_total, sign: "-" },
                ...(data.interest_expense > 0
                  ? [{ label: "Loan interest (accrued)", value: data.interest_expense, sign: "-" as const }]
                  : []),
              ]}
              totalLabel="Net Profit"
              totalValue={data.net_profit}
              totalPositive={data.net_profit >= 0}
            />

            {/* Total customer due and suppliers payable are both all-time live
                positions ("what am I owed" / "what do I owe right now"); Cash
                in Hand, unlike those, is scoped to this period — it's a till
                figure (cash sales minus cash paid out), not a running balance
                across the shop's whole history. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <HeroStat
                label="Cash in Hand"
                value={formatCurrency(data.cash_in_hand)}
                positive={data.cash_in_hand >= 0}
                hint="Cash collected from customers minus cash paid out, this period"
              />
              <HeroStat
                label="Total Customer Due"
                value={formatCurrency(data.total_customer_due_outstanding)}
                positive={false}
                hint="All-time outstanding balance owed by customers"
              />
              <HeroStat
                label="Suppliers Payable"
                value={formatCurrency(data.total_supplier_due_outstanding)}
                positive={false}
                hint="All-time outstanding balance owed to suppliers"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SummaryStat label="Gross Profit" value={formatCurrency(data.gross_profit)} />
              <SummaryStat label="Gross Margin" value={`${data.gross_margin_pct.toFixed(1)}%`} />
              <SummaryStat label="Due Created (period)" value={formatCurrency(data.period_due_created)} />
              <SummaryStat label="Due Collection" value={formatCurrency(data.due_collection)} />
              <SummaryStat label="Returns (goods value)" value={formatCurrency(data.returns_total)} />
              <SummaryStat label="Refunds Paid" value={formatCurrency(data.refunds_total)} />
            </div>

            <p className="text-xs italic text-muted-foreground">
              Investor equity and bank loan principal are financing, not earnings — they are excluded from profit and
              appear only in cash flow. Only loan interest reduces profit.
            </p>
          </>
        )}

        <div className="hidden border-t border-border pt-4 text-right text-xs text-muted-foreground print:block">
          <p className="text-sm font-semibold text-foreground">{settings?.shop_name ?? "Netro Traders"}</p>
          <p>{settings?.address ?? "Barhatta Road, opposite of Oasis Biam Laboratory School, Netrokona"}</p>
          <p>Phone Number: {settings?.phone ?? "01781989898"}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function RecordsTab() {
  const [date, setDate] = React.useState(today())
  const [month, setMonth] = React.useState(today().slice(0, 7))
  const [year, setYear] = React.useState(String(new Date().getFullYear()))

  return (
    <Tabs defaultValue="daily">
      <TabsList>
        <TabsTrigger value="daily">Daily Record</TabsTrigger>
        <TabsTrigger value="monthly">Monthly Record</TabsTrigger>
        <TabsTrigger value="yearly">Yearly Record</TabsTrigger>
      </TabsList>

      <TabsContent value="daily" className="space-y-3">
        <div className="print:hidden">
          <Label className="text-xs text-muted-foreground">Date</Label>
          <Input type="date" className="w-48" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <RecordSummary
          range={{ date_from: date, date_to: date }}
          title={`Daily Profit & Cash Flow — ${formatDateTime(date).split(",")[0]}`}
        />
      </TabsContent>

      <TabsContent value="monthly" className="space-y-3">
        <div className="print:hidden">
          <Label className="text-xs text-muted-foreground">Month</Label>
          <Input type="month" className="w-48" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <RecordSummary range={monthRange(month)} title={`Monthly Profit & Cash Flow — ${month}`} />
      </TabsContent>

      <TabsContent value="yearly" className="space-y-3">
        <div className="print:hidden">
          <Label className="text-xs text-muted-foreground">Year</Label>
          <Input type="number" className="w-32" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <RecordSummary range={yearRange(year)} title={`Yearly Profit & Cash Flow — ${year}`} />
      </TabsContent>
    </Tabs>
  )
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="money text-lg font-semibold">{value}</p>
    </div>
  )
}

function HeroStat({
  label,
  value,
  positive,
  hint,
}: {
  label: string
  value: string
  positive: boolean
  hint?: string
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`money text-2xl font-bold ${positive ? "text-[color:var(--profit)]" : "text-destructive"}`}>
        {value}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function FlowPanel({
  title,
  rows,
  totalLabel,
  totalValue,
  totalPositive,
}: {
  title: string
  rows: { label: string; value: number; sign: "+" | "-" }[]
  totalLabel: string
  totalValue: number
  totalPositive: boolean
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between py-0.5 text-sm">
            <span className="text-muted-foreground">{row.label}</span>
            <span className={row.sign === "-" ? "text-destructive" : "text-[color:var(--profit)]"}>
              {/* formatCurrency already prints a leading "-" for a negative, so the
                  row's own sign prefix is only added when the value is positive —
                  otherwise a refund would render as "-৳-500.00". */}
              {row.value > 0 ? row.sign : ""}
              {formatCurrency(row.value)}
            </span>
          </div>
        ))}
        <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
          <span>{totalLabel}</span>
          <span className={totalPositive ? "text-[color:var(--profit)]" : "text-destructive"}>
            {formatCurrency(totalValue)}
          </span>
        </div>
      </div>
    </div>
  )
}
