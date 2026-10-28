"use client"

import { Printer, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useSettings } from "@/hooks/use-settings"
import { API_URL } from "@/lib/api"
import { formatCurrency, formatDateTime } from "@/lib/format"
import type { LineItem } from "@/types"

interface InvoiceDocumentProps {
  invoiceNo: string
  createdAt: string
  documentLabel: string
  partyLabel: string
  partyName: string
  partyPhone?: string | null
  extraInfo?: { label: string; value: string }[]
  items: LineItem[]
  subtotal: number
  discountTotal: number
  vatTotal: number
  previousDue?: number
  grandTotal: number
  amountPaid?: number
  amountDue?: number
  pdfUrl?: string
}

export function InvoiceDocument({
  invoiceNo,
  createdAt,
  documentLabel,
  partyLabel,
  partyName,
  partyPhone,
  extraInfo = [],
  items,
  subtotal,
  discountTotal,
  vatTotal,
  previousDue,
  grandTotal,
  amountPaid,
  amountDue,
  pdfUrl,
}: InvoiceDocumentProps) {
  const { data: settings } = useSettings()

  return (
    // Constrained to A4 portrait (210mm) and centred so the on-screen invoice
    // matches the printed/PDF page instead of stretching to the full window.
    <div className="mx-auto w-full max-w-[210mm]">
      <div className="mb-4 flex justify-end gap-2 print:hidden">
        {pdfUrl && (
          <Button variant="outline" render={<a href={`${API_URL}${pdfUrl}`} target="_blank" rel="noopener noreferrer" />}>
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        )}
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print
        </Button>
      </div>

      <Card className="shadow-sm print:border-none print:shadow-none">
        <CardContent className="flex min-h-[297mm] flex-col gap-6 p-10 print:min-h-0 print:p-0">
          <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt={settings?.shop_name ?? "Netro Traders"} className="h-12 w-auto shrink-0 print:h-10" />
            <div className="text-left sm:text-right">
              <h3 className="text-lg font-semibold uppercase tracking-wide text-foreground">{documentLabel}</h3>
              <p className="text-sm text-muted-foreground">#{invoiceNo}</p>
              <p className="text-sm text-muted-foreground">{formatDateTime(createdAt)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">{partyLabel}</p>
              <p className="mt-1 font-medium text-foreground">{partyName}</p>
              {partyPhone && <p className="text-sm text-muted-foreground">{partyPhone}</p>}
            </div>
            {extraInfo.length > 0 && (
              <div className="space-y-1 sm:text-right">
                {extraInfo.map((info) => (
                  <p key={info.label} className="text-sm">
                    <span className="text-muted-foreground">{info.label}: </span>
                    <span className="font-medium">{info.value}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead className="text-right">VAT</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.product_name}</TableCell>
                  <TableCell className="text-right">{item.quantity}</TableCell>
                  <TableCell className="text-right">{formatCurrency(item.unit_price)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(item.discount)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(item.vat)}</TableCell>
                  <TableCell className="text-right font-medium">{formatCurrency(item.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex justify-end">
            <div className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span>-{formatCurrency(discountTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT</span>
                <span>+{formatCurrency(vatTotal)}</span>
              </div>
              {previousDue !== undefined && previousDue > 0 && (
                <div className="flex justify-between font-medium text-destructive">
                  <span>Previous Due</span>
                  <span>+{formatCurrency(previousDue)}</span>
                </div>
              )}
              {previousDue !== undefined && previousDue < 0 && (
                <div className="flex justify-between font-medium text-sky-600 dark:text-sky-400">
                  <span>Previous Credit</span>
                  <span>-{formatCurrency(Math.abs(previousDue))}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Grand Total</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
              {amountPaid !== undefined && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <span>{formatCurrency(amountPaid)}</span>
                </div>
              )}
              {amountDue !== undefined && amountDue > 0 && (
                <div className="flex justify-between font-medium text-destructive">
                  <span>Amount Due</span>
                  <span>{formatCurrency(amountDue)}</span>
                </div>
              )}
              {amountDue !== undefined && amountDue < 0 && (
                <div className="flex justify-between font-medium text-sky-600 dark:text-sky-400">
                  <span>Credit Carried Forward</span>
                  <span>{formatCurrency(Math.abs(amountDue))}</span>
                </div>
              )}
            </div>
          </div>

          {/* mt-auto anchors the footer to the bottom of the A4 sheet. */}
          <div className="mt-auto flex items-end justify-between gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
            <p className="italic">Thank you for your business.</p>
            <div className="text-right">
              <p className="text-sm font-semibold text-foreground">{settings?.shop_name ?? "Netro Traders"}</p>
              <p>{settings?.address ?? "Barhatta Road, opposite of Oasis Biam Laboratory School, Netrokona"}</p>
              <p>Phone Number: {settings?.phone ?? "01781989898"}</p>
              {settings?.invoice_footer && <p className="mt-1">{settings.invoice_footer}</p>}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
