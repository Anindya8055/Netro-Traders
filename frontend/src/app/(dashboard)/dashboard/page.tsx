"use client"

import dynamic from "next/dynamic"
import { useQuery } from "@tanstack/react-query"
import { Package, DollarSign, AlertTriangle, XCircle } from "lucide-react"
import { PageHeader } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { Skeleton } from "@/components/ui/skeleton"
import { BusinessSummary } from "@/components/dashboard/business-summary"
import { api } from "@/lib/api"
import { formatCurrency, formatNumber } from "@/lib/format"

// The dashboard was the single largest route in the app (287KB First Load JS,
// ~2-3x every other page) because these six recharts-backed widgets were all
// bundled into the initial page load. Deferring them to load after the shell
// paints keeps recharts' rendering engine out of the critical path — each one
// still has its own internal data-loading skeleton once its chunk arrives;
// this fallback only covers the brief window before the chunk itself does.
const chartFallback = <Skeleton className="h-72 w-full rounded-xl" />
const SalesOverviewChart = dynamic(
  () => import("@/components/dashboard/sales-overview-chart").then((m) => m.SalesOverviewChart),
  { ssr: false, loading: () => chartFallback }
)
const MonthlyRevenueChart = dynamic(
  () => import("@/components/dashboard/monthly-revenue-chart").then((m) => m.MonthlyRevenueChart),
  { ssr: false, loading: () => chartFallback }
)
const TopProductsChart = dynamic(
  () => import("@/components/dashboard/top-products-chart").then((m) => m.TopProductsChart),
  { ssr: false, loading: () => chartFallback }
)
const InventoryDistributionChart = dynamic(
  () => import("@/components/dashboard/inventory-distribution-chart").then((m) => m.InventoryDistributionChart),
  { ssr: false, loading: () => chartFallback }
)
const RecentSalesTable = dynamic(
  () => import("@/components/dashboard/recent-sales-table").then((m) => m.RecentSalesTable),
  { ssr: false, loading: () => chartFallback }
)
const LowStockTable = dynamic(
  () => import("@/components/dashboard/low-stock-table").then((m) => m.LowStockTable),
  { ssr: false, loading: () => chartFallback }
)

interface DashboardSummary {
  total_products: number
  total_stock_value: number
  today_sales: number
  monthly_sales: number
  low_stock_items: number
  out_of_stock_items: number
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: async () => {
      const { data } = await api.get<DashboardSummary>("/dashboard/summary")
      return data
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Your business at a glance — today, this month, and all time" />

      {/* The owner's daily record leads the page; everything else supports it. */}
      <BusinessSummary />

      {/*
        Bento grid: a 6-column track on desktop that deliberately mixes card
        sizes so the page reads as a considered layout rather than a uniform
        template. Everything collapses to a single column on mobile.
      */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6 [&>div>*]:h-full">
        {/* Primary chart — the widest, tallest tile on the page. */}
        <div className="md:col-span-2 xl:col-span-4 xl:row-span-2">
          <SalesOverviewChart />
        </div>

        {/* Small inventory tiles stacked beside it. */}
        <div className="xl:col-span-2">
          <StatCard
            label="Total Products"
            value={formatNumber(data?.total_products ?? 0)}
            icon={Package}
            isLoading={isLoading}
          />
        </div>
        <div className="xl:col-span-2">
          <StatCard
            label="Total Stock Value"
            value={formatCurrency(data?.total_stock_value ?? 0)}
            icon={DollarSign}
            isLoading={isLoading}
          />
        </div>

        <div className="xl:col-span-1">
          <StatCard
            label="Low Stock"
            value={formatNumber(data?.low_stock_items ?? 0)}
            icon={AlertTriangle}
            tone="warning"
            isLoading={isLoading}
          />
        </div>
        <div className="xl:col-span-1">
          <StatCard
            label="Out of Stock"
            value={formatNumber(data?.out_of_stock_items ?? 0)}
            icon={XCircle}
            tone="danger"
            isLoading={isLoading}
          />
        </div>

        {/* Secondary charts — medium tiles. */}
        <div className="md:col-span-2 xl:col-span-3">
          <MonthlyRevenueChart />
        </div>
        <div className="md:col-span-2 xl:col-span-3">
          <TopProductsChart />
        </div>

        {/* Wide activity table paired with a narrower distribution chart. */}
        <div className="md:col-span-2 xl:col-span-4">
          <RecentSalesTable />
        </div>
        <div className="md:col-span-2 xl:col-span-2">
          <InventoryDistributionChart />
        </div>

        {/* Low stock spans the full width as the page's closing call to action. */}
        <div className="md:col-span-2 xl:col-span-6">
          <LowStockTable />
        </div>
      </div>
    </div>
  )
}
