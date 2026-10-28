"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Wallet, ClipboardList, Coins, HandCoins, Phone } from "lucide-react"

import { PageHeader } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { EmptyState } from "@/components/shared/empty-state"
import { RepaymentDialog } from "@/components/investments/repayment-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useInvestor } from "@/hooks/use-investors"
import { formatCurrency, formatDate } from "@/lib/format"
import type { Investment } from "@/types"

export default function InvestorDetailPage() {
  const params = useParams<{ id: string }>()
  const investorId = Number(params.id)

  const { data: investor, isLoading } = useInvestor(investorId)
  const [repaying, setRepaying] = React.useState<Investment | null>(null)

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" render={<Link href="/investments" />}>
          <ArrowLeft className="h-4 w-4" />
          Back to Investment
        </Button>
      </div>

      {isLoading || !investor ? (
        <Skeleton className="mb-6 h-24 w-full" />
      ) : (
        <>
          <PageHeader
            title={investor.name}
            description={undefined}
            actions={
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-4 w-4" />
                {investor.mobile}
              </span>
            }
          />

          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Outstanding Balance"
              value={formatCurrency(investor.summary.outstanding_balance)}
              icon={Wallet}
              tone={investor.summary.outstanding_balance > 0 ? "danger" : "success"}
            />
            <StatCard
              label="Contributions"
              value={String(investor.summary.total_contributions)}
              icon={ClipboardList}
            />
            <StatCard label="Total Invested" value={formatCurrency(investor.summary.total_invested)} icon={Coins} />
            <StatCard
              label="Total Withdrawn"
              value={formatCurrency(investor.summary.total_withdrawn)}
              icon={HandCoins}
              tone="success"
            />
          </div>
        </>
      )}

      <Card className="shadow-sm">
        <CardContent>
          <h2 className="mb-4 text-base font-semibold">Investment History</h2>
          {isLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {investor?.investments.map((investment) => (
                    <TableRow key={investment.id}>
                      <TableCell className="text-muted-foreground">{formatDate(investment.investment_date)}</TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground" title={investment.notes ?? ""}>
                        {investment.notes || "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(investment.amount)}</TableCell>
                      <TableCell className="text-right">
                        {investment.outstanding_principal! > 0 ? (
                          <Badge variant="destructive">{formatCurrency(investment.outstanding_principal!)}</Badge>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm" onClick={() => setRepaying(investment)}>
                          <HandCoins className="h-4 w-4" />
                          Withdraw
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {investor?.investments.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <EmptyState
                          icon={ClipboardList}
                          title="No contributions yet"
                          description="This investor has no recorded contributions."
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <RepaymentDialog open={!!repaying} onOpenChange={(open) => !open && setRepaying(null)} investment={repaying} />
    </div>
  )
}
