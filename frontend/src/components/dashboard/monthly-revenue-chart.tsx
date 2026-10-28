"use client"

import { useQuery } from "@tanstack/react-query"
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatCurrency } from "@/lib/format"

interface RevenuePoint {
  month: string
  total: number
}

export function MonthlyRevenueChart() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "monthly-revenue"],
    queryFn: async () => {
      const { data } = await api.get<{ items: RevenuePoint[] }>("/dashboard/monthly-revenue")
      return data.items
    },
  })

  const items = data ?? []
  const maxIndex = items.reduce((best, p, i) => (p.total > (items[best]?.total ?? -Infinity) ? i : best), 0)

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          Monthly Revenue
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={items} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueBarPeak" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor="var(--accent-from)" />
                  <stop offset="100%" stopColor="var(--accent-to)" />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--foreground)" strokeOpacity={0.04} vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }}
                formatter={(value) => formatCurrency(Number(value))}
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
              <Bar dataKey="total" radius={[6, 6, 2, 2]} maxBarSize={40}>
                {items.map((_, index) => (
                  <Cell
                    key={index}
                    fill={index === maxIndex ? "url(#revenueBarPeak)" : "var(--chart-1)"}
                    fillOpacity={index === maxIndex ? 1 : 0.45}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
