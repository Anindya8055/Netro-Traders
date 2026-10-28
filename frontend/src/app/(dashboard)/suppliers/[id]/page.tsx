"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Wallet, ClipboardList, Coins, HandCoins, Phone } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { EmptyState } from "@/components/shared/empty-state"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useSupplier, useSupplierPurchases } from "@/hooks/use-suppliers"
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format"
import type { LineItem } from "@/types"

function itemsSummary(items: LineItem[] | undefined): string {
  if (!items || items.length === 0) return "—"
  const names = items.map((i) => `${i.product_name} ×${formatNumber(i.quantity)}`)
  return names.join(", ")
}

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>()
  const supplierId = Number(params.id)

  const { data: supplier, isLoading } = useSupplier(supplierId)
  const [page, setPage] = React.useState(1)
  const { data: purchases, isLoading: purchasesLoading } = useSupplierPurchases(supplierId, page)

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" render={<Link href="/suppliers" />}>
          <ArrowLeft className="h-4 w-4" />
          Back to Suppliers
        </Button>
      </div>

      {isLoading || !supplier ? (
        <Skeleton className="mb-6 h-24 w-full" />
      ) : (
        <>
          <PageHeader
            title={supplier.name}
            description={undefined}
            actions={
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-4 w-4" />
                {supplier.mobile}
              </span>
            }
          />

          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label={supplier.summary.outstanding_due < 0 ? "Credit" : "Outstanding Due"}
              value={formatCurrency(Math.abs(supplier.summary.outstanding_due))}
              icon={Wallet}
              tone={supplier.summary.outstanding_due > 0 ? "danger" : supplier.summary.outstanding_due < 0 ? "gradient" : "success"}
            />
            <StatCard label="Total Orders" value={formatNumber(supplier.summary.total_orders)} icon={ClipboardList} />
            <StatCard label="Total Purchased" value={formatCurrency(supplier.summary.total_spent)} icon={Coins} />
            <StatCard label="Total Paid" value={formatCurrency(supplier.summary.total_paid)} icon={HandCoins} tone="success" />
          </div>
        </>
      )}

      <Card className="shadow-sm">
        <CardContent>
          <h2 className="mb-4 text-base font-semibold">Purchase History</h2>
          {purchasesLoading ? (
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
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchases?.items.map((purchase) => (
                    <TableRow key={purchase.id}>
                      <TableCell className="font-medium">
                        <Link href={`/purchases/${purchase.id}`} className="text-primary hover:underline">
                          {purchase.invoice_no}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatDateTime(purchase.created_at)}</TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground" title={itemsSummary(purchase.items)}>
                        {itemsSummary(purchase.items)}
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(purchase.grand_total)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(purchase.amount_paid)}</TableCell>
                      <TableCell className="text-right">
                        {purchase.amount_due > 0 ? (
                          <span className="font-medium text-destructive">{formatCurrency(purchase.amount_due)}</span>
                        ) : purchase.amount_due < 0 ? (
                          <span className="font-medium text-sky-600 dark:text-sky-400">
                            Credit {formatCurrency(Math.abs(purchase.amount_due))}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={purchase.status === "completed" ? "outline" : "secondary"}
                          className="capitalize"
                        >
                          {purchase.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {purchases?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7}>
                        <EmptyState icon={ClipboardList} title="No purchases yet" description="This supplier has no recorded purchases." />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <PaginationFooter meta={purchases?.meta} onPageChange={setPage} />
      </Card>
    </div>
  )
}
