"use client"

import { useParams } from "next/navigation"
import { PageHeader } from "@/components/shared/page-header"
import { InvoiceDocument } from "@/components/invoice/invoice-document"
import { Skeleton } from "@/components/ui/skeleton"
import { usePurchase } from "@/hooks/use-purchases"

export default function PurchaseDetailPage() {
  const params = useParams<{ id: string }>()
  const { data: purchase, isLoading } = usePurchase(Number(params.id))

  if (isLoading || !purchase) {
    return (
      <div>
        <PageHeader title="Purchase Invoice" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader title="Purchase Invoice" description={purchase.invoice_no} />
      <InvoiceDocument
        invoiceNo={purchase.invoice_no}
        createdAt={purchase.created_at}
        documentLabel="Purchase Invoice"
        partyLabel="Supplier"
        partyName={purchase.supplier ?? "—"}
        partyPhone={purchase.supplier_mobile}
        extraInfo={[
          { label: "Recorded by", value: purchase.created_by ?? "—" },
          { label: "Payment Method", value: purchase.payment_method.replace("_", " ") },
        ]}
        items={purchase.items ?? []}
        subtotal={purchase.subtotal}
        discountTotal={purchase.discount_total}
        vatTotal={purchase.vat_total}
        previousDue={purchase.previous_due}
        grandTotal={purchase.grand_total}
        amountPaid={purchase.amount_paid}
        amountDue={purchase.amount_due}
        pdfUrl={`/purchases/${purchase.id}/pdf`}
      />
    </div>
  )
}
