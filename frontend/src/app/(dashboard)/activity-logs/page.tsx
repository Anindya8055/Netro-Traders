"use client"

import * as React from "react"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { PaginationFooter } from "@/components/shared/pagination-footer"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useActivityLogs, type ActivityLogFilters } from "@/hooks/use-activity-logs"
import { formatDateTime } from "@/lib/format"

export default function ActivityLogsPage() {
  return (
    <RequireRole roles={["admin"]}>
      <ActivityLogsContent />
    </RequireRole>
  )
}

function ActivityLogsContent() {
  const [filters, setFilters] = React.useState<ActivityLogFilters>({ page: 1, page_size: 20 })
  const { data, isLoading } = useActivityLogs(filters)

  return (
    <div>
      <PageHeader title="Activity Logs" description="Audit trail of every action taken across the system" />

      <Card className="shadow-sm">
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>IP Address</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-muted-foreground">{formatDateTime(log.created_at)}</TableCell>
                      <TableCell className="font-medium">{log.user}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{log.action.replace(/_/g, " ")}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{log.details || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{log.ip_address || "—"}</TableCell>
                    </TableRow>
                  ))}
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                        No activity recorded yet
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
