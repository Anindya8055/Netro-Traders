"use client"

import * as React from "react"
import Link from "next/link"
import { Plus, ShoppingCart, HandCoins } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useSales, type SaleFilters } from "@/hooks/use-sales"
import { formatCurrency, formatDateTime } from "@/lib/format"

export default function SalesPage() {
  const [filters, setFilters] = React.useState<SaleFilters>({ page: 1, page_size: 10 })
  const { data, isLoading } = useSales(filters)

  return (
    <div>
      <PageHeader
        title="Sales"
        description="Point of sale invoices"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" render={<Link href="/sales/due-clear" />}>
              <HandCoins className="h-4 w-4" />
              Due Clear
            </Button>
            <Button render={<Link href="/sales/new" />}>
              <Plus className="h-4 w-4" />
              New Sale
            </Button>
          </div>
        }
      />

      <Card className="shadow-sm">
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Due</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-medium">
                        <Link href={`/sales/${sale.id}`} className="hover:underline">
                          {sale.invoice_no}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {sale.customer}
                        {sale.is_due_payment && (
                          <Badge variant="outline" className="ml-2 text-emerald-600 dark:text-emerald-400">
                            Due Payment
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatDateTime(sale.created_at)}</TableCell>
                      <TableCell className="capitalize text-muted-foreground">{sale.payment_method.replace("_", " ")}</TableCell>
                      <TableCell className="text-right">{formatCurrency(sale.grand_total)}</TableCell>
                      <TableCell className="text-right">
                        {sale.amount_due > 0 ? (
                          <Badge variant="destructive">{formatCurrency(sale.amount_due)}</Badge>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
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
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7}>
                        <EmptyState icon={ShoppingCart} title="No sales recorded yet" description="Start a new sale to see it appear here." />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <PaginationFooter meta={data?.meta} onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))} />
      </Card>
    </div>
  )
}
