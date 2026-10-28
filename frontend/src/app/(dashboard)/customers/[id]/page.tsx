"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Wallet, ShoppingBag, Coins, HandCoins, Phone } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { EmptyState } from "@/components/shared/empty-state"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useCustomer, useCustomerSales } from "@/hooks/use-customers"
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format"
import type { LineItem } from "@/types"

function itemsSummary(items: LineItem[] | undefined): string {
  if (!items || items.length === 0) return "—"
  const names = items.map((i) => `${i.product_name} ×${formatNumber(i.quantity)}`)
  return names.join(", ")
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>()
  const customerId = Number(params.id)

  const { data: customer, isLoading } = useCustomer(customerId)
  const [page, setPage] = React.useState(1)
  const { data: sales, isLoading: salesLoading } = useCustomerSales(customerId, page)

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" render={<Link href="/customers" />}>
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Button>
      </div>

      {isLoading || !customer ? (
        <Skeleton className="mb-6 h-24 w-full" />
      ) : (
        <>
          <PageHeader
            title={customer.name}
            description={undefined}
            actions={
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-4 w-4" />
                {customer.mobile}
              </span>
            }
          />

          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Outstanding Due"
              value={formatCurrency(customer.summary.outstanding_due)}
              icon={Wallet}
              tone={customer.summary.outstanding_due > 0 ? "danger" : "success"}
            />
            <StatCard label="Total Orders" value={formatNumber(customer.summary.total_orders)} icon={ShoppingBag} />
            <StatCard label="Total Purchased" value={formatCurrency(customer.summary.total_spent)} icon={Coins} />
            <StatCard label="Total Paid" value={formatCurrency(customer.summary.total_paid)} icon={HandCoins} tone="success" />
          </div>
        </>
      )}

      <Card className="shadow-sm">
        <CardContent>
          <h2 className="mb-4 text-base font-semibold">Purchase History</h2>
          {salesLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Date &amp; Time</TableHead>
                    <TableHead>Products</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Due</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sales?.items.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-medium">
                        <Link href={`/sales/${sale.id}`} className="text-primary hover:underline">
                          {sale.invoice_no}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatDateTime(sale.created_at)}</TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground" title={itemsSummary(sale.items)}>
                        {itemsSummary(sale.items)}
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(sale.grand_total)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(sale.amount_paid)}</TableCell>
                      <TableCell className="text-right">
                        {sale.amount_due > 0 ? (
                          <span className="font-medium text-destructive">{formatCurrency(sale.amount_due)}</span>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
                      </TableCell>
                      <TableCell className="capitalize text-muted-foreground">
                        {sale.payment_method.replace("_", " ")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={sale.status === "completed" ? "outline" : "secondary"}
                          className="capitalize"
                        >
                          {sale.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {sales?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8}>
                        <EmptyState icon={ShoppingBag} title="No purchases yet" description="This customer has no recorded sales." />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <PaginationFooter meta={sales?.meta} onPageChange={setPage} />
      </Card>
    </div>
  )
}
