"use client"

import * as React from "react"
import { Plus, AlertTriangle, XCircle, Boxes, History } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { StockBadge } from "@/components/shared/stock-badge"
import { StockAdjustmentDialog } from "@/components/inventory/stock-adjustment-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useInventoryAlerts, useInventoryLogs, useInventoryOverview } from "@/hooks/use-inventory"
import { useAuth } from "@/hooks/use-auth"
import { formatDateTime, formatNumber } from "@/lib/format"
import type { StockStatus } from "@/types"

export default function InventoryPage() {
  const { hasRole } = useAuth()
  const canAdjust = hasRole("admin")

  const [adjustOpen, setAdjustOpen] = React.useState(false)
  const [overviewPage, setOverviewPage] = React.useState(1)
  const [logFilters, setLogFilters] = React.useState<{ movement_type?: string; page: number }>({ page: 1 })

  const { data: overview, isLoading: overviewLoading } = useInventoryOverview({ page: overviewPage, page_size: 10 })
  const { data: alerts } = useInventoryAlerts()
  const { data: logs, isLoading: logsLoading } = useInventoryLogs(logFilters)

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Real-time stock levels and movement history"
        actions={
          canAdjust && (
            <Button onClick={() => setAdjustOpen(true)}>
              <Plus className="h-4 w-4" />
              Stock Adjustment
            </Button>
          )
        }
      />

      {((alerts?.low_stock.length ?? 0) > 0 || (alerts?.out_of_stock.length ?? 0) > 0) && (
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(alerts?.out_of_stock.length ?? 0) > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
              <XCircle className="h-4 w-4 shrink-0" />
              {alerts?.out_of_stock.length} product(s) are completely out of stock
            </div>
          )}
          {(alerts?.low_stock.length ?? 0) > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {alerts?.low_stock.length} product(s) are running low on stock
            </div>
          )}
        </div>
      )}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Stock Overview</TabsTrigger>
          <TabsTrigger value="history">Movement History</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card className="shadow-sm">
            <CardContent>
              {overviewLoading ? (
                <Skeleton className="h-96 w-full" />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>SKU</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead className="text-right">Current Stock</TableHead>
                        <TableHead className="text-right">Reserved</TableHead>
                        <TableHead className="text-right">Available</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overview?.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="text-muted-foreground">{item.sku}</TableCell>
                          <TableCell className="font-medium">{item.name}</TableCell>
                          <TableCell className="text-muted-foreground">{item.warehouse_location || "—"}</TableCell>
                          <TableCell className="text-right">{formatNumber(item.current_stock)}</TableCell>
                          <TableCell className="text-right">{formatNumber(item.reserved_stock)}</TableCell>
                          <TableCell className="text-right">{formatNumber(item.available_stock)}</TableCell>
                          <TableCell>
                            <StockBadge status={item.stock_status as StockStatus} />
                          </TableCell>
                        </TableRow>
                      ))}
                      {overview?.items.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7}>
                            <EmptyState icon={Boxes} title="No products found" />
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
            <PaginationFooter meta={overview?.meta} onPageChange={setOverviewPage} />
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card className="shadow-sm">
            <CardContent>
              <div className="mb-4 max-w-56">
                <Select
                  value={logFilters.movement_type ?? "all"}
                  onValueChange={(v) => setLogFilters({ page: 1, movement_type: !v || v === "all" ? undefined : v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All Movement Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Movement Types</SelectItem>
                    <SelectItem value="purchase">Purchase</SelectItem>
                    <SelectItem value="sale">Sale</SelectItem>
                    <SelectItem value="return">Return</SelectItem>
                    <SelectItem value="adjustment">Adjustment</SelectItem>
                    <SelectItem value="damage">Damage</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {logsLoading ? (
                <Skeleton className="h-96 w-full" />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Change</TableHead>
                        <TableHead className="text-right">Stock After</TableHead>
                        <TableHead>By</TableHead>
                        <TableHead>Note</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs?.items.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-muted-foreground">{formatDateTime(log.created_at)}</TableCell>
                          <TableCell className="font-medium">{log.product_name}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize">{log.movement_type}</Badge>
                          </TableCell>
                          <TableCell className={`text-right ${log.quantity_change >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                            {log.quantity_change >= 0 ? "+" : ""}
                            {formatNumber(log.quantity_change)}
                          </TableCell>
                          <TableCell className="text-right">{formatNumber(log.stock_after)}</TableCell>
                          <TableCell className="text-muted-foreground">{log.created_by}</TableCell>
                          <TableCell className="text-muted-foreground">{log.note || "—"}</TableCell>
                        </TableRow>
                      ))}
                      {logs?.items.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7}>
                            <EmptyState icon={History} title="No stock movements recorded yet" />
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
            <PaginationFooter meta={logs?.meta} onPageChange={(page) => setLogFilters((prev) => ({ ...prev, page }))} />
          </Card>
        </TabsContent>
      </Tabs>

      {canAdjust && <StockAdjustmentDialog open={adjustOpen} onOpenChange={setAdjustOpen} />}
    </div>
  )
}
