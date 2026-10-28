"use client"

import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { StockBadge } from "@/components/shared/stock-badge"
import { api } from "@/lib/api"
import { formatNumber } from "@/lib/format"
import type { Product } from "@/types"

export function LowStockTable() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "low-stock"],
    queryFn: async () => {
      const { data } = await api.get<{ items: Product[] }>("/dashboard/low-stock")
      return data.items
    },
  })

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Low Stock Items</CardTitle>
        <Link href="/inventory" className="text-xs font-medium text-primary transition-opacity hover:opacity-70">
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
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Minimum</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell className="money text-right font-medium">{formatNumber(product.current_stock)}</TableCell>
                  <TableCell className="money text-right text-muted-foreground">{formatNumber(product.minimum_stock)}</TableCell>
                  <TableCell>
                    <StockBadge status={product.stock_status} />
                  </TableCell>
                </TableRow>
              ))}
              {(data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                    All products are sufficiently stocked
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
