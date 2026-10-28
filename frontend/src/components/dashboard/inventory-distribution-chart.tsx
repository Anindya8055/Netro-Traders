"use client"

import { useQuery } from "@tanstack/react-query"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, Legend } from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatNumber } from "@/lib/format"

interface DistributionPoint {
  category: string
  stock: number
}

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"]

export function InventoryDistributionChart() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "inventory-distribution"],
    queryFn: async () => {
      const { data } = await api.get<{ items: DistributionPoint[] }>("/dashboard/inventory-distribution")
      return data.items
    },
  })

  return (
    <Card className="border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          Inventory Distribution
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={data}
                dataKey="stock"
                nameKey="category"
                innerRadius={58}
                outerRadius={90}
                paddingAngle={3}
                stroke="var(--card)"
                strokeWidth={2}
              >
                {(data ?? []).map((_, index) => (
                  <Cell key={index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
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
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }}
              />
            </PieChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
