"use client"

import { useQuery } from "@tanstack/react-query"
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatNumber } from "@/lib/format"

interface TopProduct {
  product_id: number
  name: string
  quantity_sold: number
  revenue: number
}

const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"]

export function TopProductsChart() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "top-products"],
    queryFn: async () => {
      const { data } = await api.get<{ items: TopProduct[] }>("/dashboard/top-products")
      return data.items
    },
  })

  const items = data ?? []

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          Top Selling Products
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={items} layout="vertical" margin={{ left: 8, right: 16, top: 8, bottom: 0 }}>
              <CartesianGrid stroke="var(--foreground)" strokeOpacity={0.04} horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={120}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }}
                formatter={(value) => `${formatNumber(Number(value))} units`}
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
              <Bar dataKey="quantity_sold" radius={[0, 6, 6, 0]} maxBarSize={22}>
                {items.map((_, index) => (
                  <Cell key={index} fill={SERIES[index % SERIES.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
