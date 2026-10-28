"use client"

import * as React from "react"
import Link from "next/link"
import { Plus, ClipboardList, HandCoins } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { RequireRole } from "@/components/shared/require-role"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { usePurchases, type PurchaseFilters } from "@/hooks/use-purchases"
import { useAuth } from "@/hooks/use-auth"
import { formatCurrency, formatDateTime } from "@/lib/format"

export default function PurchasesPage() {
  return (
    <RequireRole roles={["admin", "manager"]}>
      <PurchasesContent />
    </RequireRole>
  )
}

function PurchasesContent() {
  const { hasRole } = useAuth()
  const canManage = hasRole("admin")
  const [filters, setFilters] = React.useState<PurchaseFilters>({ page: 1, page_size: 10 })
  const { data, isLoading } = usePurchases(filters)

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Purchase invoices recorded from suppliers"
        actions={
          canManage && (
            <div className="flex items-center gap-2">
              <Button variant="outline" render={<Link href="/purchases/due-payment" />}>
                <HandCoins className="h-4 w-4" />
                Pay / Advance
              </Button>
              <Button render={<Link href="/purchases/new" />}>
                <Plus className="h-4 w-4" />
                New Purchase
              </Button>
            </div>
          )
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
                    <TableHead>Supplier</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Recorded By</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Due</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((purchase) => (
                    <TableRow key={purchase.id} className="cursor-pointer">
                      <TableCell className="font-medium">
                        <Link href={`/purchases/${purchase.id}`} className="hover:underline">
                          {purchase.invoice_no}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {purchase.supplier}
                        {purchase.is_due_payment && (
                          <Badge variant="outline" className="ml-2 text-emerald-600 dark:text-emerald-400">
                            Due Payment
                          </Badge>
                        )}
                        {purchase.is_advance_payment && (
                          <Badge variant="outline" className="ml-2 text-sky-600 dark:text-sky-400">
                            Advance
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatDateTime(purchase.created_at)}</TableCell>
                      <TableCell className="text-muted-foreground">{purchase.created_by}</TableCell>
                      <TableCell className="capitalize text-muted-foreground">{purchase.payment_method.replace("_", " ")}</TableCell>
                      <TableCell className="text-right">{formatCurrency(purchase.grand_total)}</TableCell>
                      <TableCell className="text-right">
                        {purchase.amount_due > 0 ? (
                          <Badge variant="destructive">{formatCurrency(purchase.amount_due)}</Badge>
                        ) : purchase.amount_due < 0 ? (
                          <Badge variant="outline" className="text-sky-600 dark:text-sky-400">
                            Credit {formatCurrency(Math.abs(purchase.amount_due))}
                          </Badge>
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
                      <TableCell colSpan={8}>
                        <EmptyState icon={ClipboardList} title="No purchases recorded yet" description="Create a purchase invoice to receive stock from a supplier." />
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
