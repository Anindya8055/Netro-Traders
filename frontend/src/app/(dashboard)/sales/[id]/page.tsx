"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { InvoiceDocument } from "@/components/invoice/invoice-document"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { RecordReturnDialog } from "@/components/sales/record-return-dialog"
import { useSale, useCancelSale } from "@/hooks/use-sales"
import { useSaleReturns } from "@/hooks/use-returns"
import { useAuth } from "@/hooks/use-auth"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/format"

export default function SaleDetailPage() {
  const params = useParams<{ id: string }>()
  const { hasRole } = useAuth()
  const { data: sale, isLoading } = useSale(Number(params.id))
  const cancelSale = useCancelSale()
  const { data: returns } = useSaleReturns(sale ? sale.id : null)
  const [returnDialogOpen, setReturnDialogOpen] = React.useState(false)

  if (isLoading || !sale) {
    return (
      <div>
        <PageHeader title="Sale Invoice" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  async function handleCancel() {
    if (!sale) return
    try {
      await cancelSale.mutateAsync(sale.id)
      toast.success("Sale cancelled and stock restored")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to cancel sale"))
    }
  }

  return (
    <div>
      <PageHeader
        title="Sale Invoice"
        description={sale.invoice_no}
        actions={
          <div className="flex items-center gap-2 print:hidden">
            <Badge variant="outline" className="capitalize">{sale.status}</Badge>
            {hasRole("admin") && sale.status === "completed" && (
              <>
                <Button variant="outline" onClick={() => setReturnDialogOpen(true)}>
                  Record Return
                </Button>
                <Button variant="outline" onClick={handleCancel} disabled={cancelSale.isPending}>
                  {cancelSale.isPending ? "Cancelling..." : "Cancel Sale"}
                </Button>
              </>
            )}
          </div>
        }
      />
      {hasRole("admin") && <RecordReturnDialog sale={sale} open={returnDialogOpen} onOpenChange={setReturnDialogOpen} />}
      <InvoiceDocument
        invoiceNo={sale.invoice_no}
        createdAt={sale.created_at}
        documentLabel="Sales Invoice"
        partyLabel="Customer"
        partyName={sale.customer}
        partyPhone={sale.customer_phone}
        extraInfo={[
          { label: "Payment Method", value: sale.payment_method.replace("_", " ") },
          { label: "Served by", value: sale.created_by ?? "—" },
        ]}
        items={sale.items ?? []}
        subtotal={sale.subtotal}
        discountTotal={sale.discount_total}
        vatTotal={sale.vat_total}
        previousDue={sale.previous_due}
        grandTotal={sale.grand_total}
        amountPaid={sale.amount_paid}
        amountDue={sale.amount_due}
        pdfUrl={`/sales/${sale.id}/pdf`}
      />

      {returns && returns.length > 0 && (
        <div className="mt-6 space-y-2 print:hidden">
          <h3 className="text-sm font-semibold">Returns</h3>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Return No</th>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-right">Goods Value</th>
                  <th className="px-3 py-2 text-right">Refund</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-3 py-2">{r.return_no}</td>
                    <td className="px-3 py-2">{formatDate(r.created_at)}</td>
                    <td className="money px-3 py-2 text-right">{formatCurrency(r.goods_value)}</td>
                    <td className="money px-3 py-2 text-right">{formatCurrency(r.refund_amount)}</td>
                    <td className="money px-3 py-2 text-right">{formatCurrency(r.credit_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
