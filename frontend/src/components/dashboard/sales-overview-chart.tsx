"use client"

import { useQuery } from "@tanstack/react-query"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/format"

interface SalesPoint {
  date: string
  total: number
}

export function SalesOverviewChart() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "sales-overview"],
    queryFn: async () => {
      const { data } = await api.get<{ items: SalesPoint[] }>("/dashboard/sales-overview")
      return data.items
    },
  })

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          Sales Overview
          <span className="ml-2 normal-case tracking-normal text-muted-foreground/60">last 14 days</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="salesStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--accent-from)" />
                  <stop offset="100%" stopColor="var(--accent-to)" />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--foreground)" strokeOpacity={0.04} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => formatDate(v)}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                minTickGap={24}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                cursor={{ stroke: "var(--accent-from)", strokeOpacity: 0.35, strokeWidth: 1 }}
                formatter={(value) => formatCurrency(Number(value))}
                labelFormatter={(v) => formatDate(v as string)}
                wrapperClassName="money"
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  fontSize: 12,
                  boxShadow: "0 8px 24px -8px rgb(0 0 0 / 0.45)",
                }}
                labelStyle={{ color: "var(--muted-foreground)", fontSize: 11, marginBottom: 2 }}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="url(#salesStroke)"
                fill="url(#salesFill)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3.5, fill: "var(--accent-to)", stroke: "var(--background)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
