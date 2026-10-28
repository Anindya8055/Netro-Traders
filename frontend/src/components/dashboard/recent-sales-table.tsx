"use client"

import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatCurrency, formatDateTime } from "@/lib/format"
import type { Sale } from "@/types"

export function RecentSalesTable() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "recent-sales"],
    queryFn: async () => {
      const { data } = await api.get<{ items: Sale[] }>("/dashboard/recent-sales")
      return data.items
    },
  })

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Recent Sales</CardTitle>
        <Link href="/sales" className="text-xs font-medium text-primary transition-opacity hover:opacity-70">
          View all
        </Link>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).map((sale) => (
                <TableRow key={sale.id}>
                  <TableCell className="money font-medium">
                    <Link href={`/sales/${sale.id}`} className="text-blue-600 hover:underline dark:text-blue-400">
                      {sale.invoice_no}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{sale.customer}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(sale.created_at)}</TableCell>
                  <TableCell className="money text-right font-medium">{formatCurrency(sale.grand_total)}</TableCell>
                  <TableCell>
                    <Badge variant={sale.status === "completed" ? "outline" : "secondary"} className="capitalize">
                      {sale.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {(data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                    No sales yet
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
