import path from "path";
import fs from "fs";
import PDFDocument from "pdfkit";
import { toNumber } from "./money";
import { formatBusinessDateTime } from "./businessTime";
import type { Prisma } from "@prisma/client";

const LOGO_PATH = path.join(__dirname, "..", "static", "logo.png");
const MM = 2.834645669; // points per millimeter

const COLORS = {
  accent: "#0f766e",
  headerBg: "#f1f5f9",
  headerText: "#334155",
  border: "#e2e8f0",
  footer: "#64748b",
  footerName: "#334155",
};

export interface InvoiceLineItemLike {
  productName: string | null;
  quantity: Prisma.Decimal | number;
  unitPrice: Prisma.Decimal | number;
  discount: Prisma.Decimal | number;
  vat: Prisma.Decimal | number;
  total: Prisma.Decimal | number;
}

export interface BuildInvoicePdfOptions {
  documentLabel: string;
  invoiceNo: string;
  createdAt: Date;
  partyLabel: string;
  partyName: string;
  extraInfo: [string, string][];
  items: InvoiceLineItemLike[];
  subtotal: Prisma.Decimal | number;
  discountTotal: Prisma.Decimal | number;
  vatTotal: Prisma.Decimal | number;
  grandTotal: Prisma.Decimal | number;
  amountPaid?: Prisma.Decimal | number | null;
  amountDue?: Prisma.Decimal | number | null;
  previousDue?: Prisma.Decimal | number | null;
  settings: {
    shopName?: string | null;
    phone?: string | null;
    address?: string | null;
    invoiceFooter?: string | null;
    currency?: string | null;
  } | null;
}

function withThousands(fixed: string): string {
  const negative = fixed.startsWith("-");
  const [intPart, decPart] = (negative ? fixed.slice(1) : fixed).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${grouped}.${decPart}`;
}

const fmt = (v: Prisma.Decimal | number) => withThousands(toNumber(v).toFixed(2));

export async function buildInvoicePdf(opts: BuildInvoicePdfOptions): Promise<Buffer> {
  const margin = 18 * MM;
  const doc = new PDFDocument({ size: "A4", margin });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  const pageWidth = doc.page.width - margin * 2;
  const leftX = margin;
  const rightColX = margin + pageWidth * 0.55;
  const rightColWidth = pageWidth * 0.45;

  // --- Accent bar across the top of the page ---
  doc.rect(0, 0, doc.page.width, 6).fill(COLORS.accent);

  // --- Header: logo top-left, document label/invoice/date top-right ---
  const headerTop = margin + 6;
  if (fs.existsSync(LOGO_PATH)) {
    doc.image(LOGO_PATH, leftX, headerTop, { width: 30 * MM, height: 11.5 * MM });
  }
  doc.fontSize(20).font("Helvetica-Bold").fillColor(COLORS.accent);
  doc.text(opts.documentLabel.toUpperCase(), rightColX, headerTop, { width: rightColWidth, align: "right" });
  doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
  doc.text(`Invoice #${opts.invoiceNo}`, rightColX, headerTop + 26, { width: rightColWidth, align: "right" });
  doc.text(formatDateTime(opts.createdAt), rightColX, headerTop + 39, { width: rightColWidth, align: "right" });

  let y = headerTop + 11.5 * MM + 20;
  doc
    .strokeColor(COLORS.border)
    .lineWidth(1)
    .moveTo(leftX, y)
    .lineTo(leftX + pageWidth, y)
    .stroke();
  y += 16;

  // --- Party info panel ---
  const partyBoxTop = y;
  const partyLines = 1 + opts.extraInfo.length;
  const partyBoxHeight = 14 + partyLines * 14 + 10;
  doc.roundedRect(leftX, partyBoxTop, pageWidth, partyBoxHeight, 4).fillColor(COLORS.headerBg).fill();
  let py = partyBoxTop + 12;
  doc.fontSize(8).font("Helvetica-Bold").fillColor(COLORS.footer);
  doc.text(opts.partyLabel.toUpperCase(), leftX + 14, py);
  py += 13;
  doc.fontSize(11).font("Helvetica-Bold").fillColor("#111111");
  doc.text(opts.partyName, leftX + 14, py);
  py += 15;
  doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
  for (const [label, value] of opts.extraInfo) {
    doc.text(`${label}: ${value}`, leftX + 14, py);
    py += 13;
  }
  y = partyBoxTop + partyBoxHeight + 18;

  // --- Items table ---
  // PDFKit's built-in fonts can't render currency symbols like ৳, so amounts
  // print as bare numbers and the currency is named once, in the column headers,
  // rather than repeated on every cell.
  const currencyCode = (opts.settings?.currency || "BDT").toUpperCase();
  const columns = [
    { label: "Product", width: pageWidth * 0.32, align: "left" as const },
    { label: "Qty", width: pageWidth * 0.11, align: "right" as const },
    { label: `Unit Price (${currencyCode})`, width: pageWidth * 0.15, align: "right" as const },
    { label: "Discount", width: pageWidth * 0.14, align: "right" as const },
    { label: "VAT", width: pageWidth * 0.12, align: "right" as const },
    { label: `Total (${currencyCode})`, width: pageWidth * 0.16, align: "right" as const },
  ];

  function drawRow(values: string[], opts2: { bold?: boolean; header?: boolean; zebra?: boolean } = {}) {
    const rowHeight = 22;
    if (opts2.header) {
      doc.rect(leftX, y, pageWidth, rowHeight).fill(COLORS.accent);
    } else if (opts2.zebra) {
      doc.rect(leftX, y, pageWidth, rowHeight).fill(COLORS.headerBg);
    }
    doc.fillColor(opts2.header ? "#ffffff" : "#111111");
    doc.font(opts2.bold || opts2.header ? "Helvetica-Bold" : "Helvetica").fontSize(9);
    let x = leftX;
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      doc.text(values[i], x + 6, y + 6, { width: col.width - 10, align: col.align });
      x += col.width;
    }
    if (!opts2.header) {
      doc
        .strokeColor(COLORS.border)
        .lineWidth(0.5)
        .moveTo(leftX, y + rowHeight)
        .lineTo(leftX + pageWidth, y + rowHeight)
        .stroke();
    }
    y += rowHeight;
  }

  let tableSectionTop = y;
  drawRow(
    columns.map((c) => c.label),
    { header: true }
  );
  opts.items.forEach((item, idx) => {
    if (y > doc.page.height - margin - 170) {
      // Close the border box for the section that fit on this page before
      // starting a fresh one — the box can't span a page break.
      doc.strokeColor(COLORS.border).lineWidth(1).rect(leftX, tableSectionTop, pageWidth, y - tableSectionTop).stroke();
      doc.addPage();
      doc.rect(0, 0, doc.page.width, 6).fill(COLORS.accent);
      y = margin + 20;
      tableSectionTop = y;
    }
    drawRow(
      [
        item.productName ?? "",
        String(toNumber(item.quantity)),
        fmt(item.unitPrice),
        fmt(item.discount),
        fmt(item.vat),
        fmt(item.total),
      ],
      { zebra: idx % 2 === 1 }
    );
  });
  doc.strokeColor(COLORS.border).lineWidth(1).rect(leftX, tableSectionTop, pageWidth, y - tableSectionTop).stroke();
  y += 20;

  // --- Summary panel (boxed, bottom-right aligned) ---
  const summaryWidth = 75 * MM;
  const summaryX = leftX + pageWidth - summaryWidth;
  const summaryLabelWidth = summaryWidth * 0.55;
  const summaryValueWidth = summaryWidth * 0.45;

  const summaryLines: { label: string; value: string; bold?: boolean; lineAbove?: boolean }[] = [
    { label: "Subtotal", value: fmt(opts.subtotal) },
    { label: "Discount", value: `-${fmt(opts.discountTotal)}` },
    { label: "VAT", value: `+${fmt(opts.vatTotal)}` },
  ];
  if (opts.previousDue !== undefined && opts.previousDue !== null && toNumber(opts.previousDue) > 0) {
    summaryLines.push({ label: "Previous Due", value: `+${fmt(opts.previousDue)}` });
  }
  if (opts.previousDue !== undefined && opts.previousDue !== null && toNumber(opts.previousDue) < 0) {
    summaryLines.push({ label: "Previous Credit", value: `-${fmt(Math.abs(toNumber(opts.previousDue)))}` });
  }
  summaryLines.push({ label: "Grand Total", value: fmt(opts.grandTotal), bold: true, lineAbove: true });
  if (opts.amountPaid !== undefined && opts.amountPaid !== null) {
    summaryLines.push({ label: "Amount Paid", value: fmt(opts.amountPaid) });
  }
  if (opts.amountDue !== undefined && opts.amountDue !== null && toNumber(opts.amountDue) > 0) {
    summaryLines.push({ label: "Amount Due", value: fmt(opts.amountDue) });
  }
  if (opts.amountDue !== undefined && opts.amountDue !== null && toNumber(opts.amountDue) < 0) {
    summaryLines.push({ label: "Credit Carried Forward", value: fmt(Math.abs(toNumber(opts.amountDue))) });
  }

  const summaryBoxTop = y;
  const summaryBoxHeight = summaryLines.length * 16 + 20;
  doc.roundedRect(summaryX, summaryBoxTop, summaryWidth, summaryBoxHeight, 4).strokeColor(COLORS.border).lineWidth(1).stroke();
  let sy = summaryBoxTop + 12;
  for (const line of summaryLines) {
    if (line.lineAbove) {
      doc
        .strokeColor(COLORS.headerText)
        .lineWidth(0.75)
        .moveTo(summaryX + 10, sy - 2)
        .lineTo(summaryX + summaryWidth - 10, sy - 2)
        .stroke();
      sy += 4;
    }
    doc.font(line.bold ? "Helvetica-Bold" : "Helvetica").fontSize(9.5).fillColor(line.bold ? COLORS.accent : "#111111");
    doc.text(line.label, summaryX + 10, sy, { width: summaryLabelWidth, align: "left" });
    doc.text(line.value, summaryX + summaryLabelWidth, sy, { width: summaryValueWidth - 10, align: "right" });
    sy += 16;
  }
  y = summaryBoxTop + summaryBoxHeight + 36;

  // --- Signature lines ---
  if (y < doc.page.height - margin - 60) {
    const sigWidth = pageWidth * 0.35;
    doc.strokeColor(COLORS.footer).lineWidth(0.75);
    doc.moveTo(leftX, y).lineTo(leftX + sigWidth, y).stroke();
    doc.moveTo(leftX + pageWidth - sigWidth, y).lineTo(leftX + pageWidth, y).stroke();
    doc.fontSize(8).font("Helvetica").fillColor(COLORS.footer);
    doc.text(`${opts.partyLabel} Signature`, leftX, y + 4, { width: sigWidth });
    doc.text("Authorized Signature", leftX + pageWidth - sigWidth, y + 4, { width: sigWidth, align: "right" });
    y += 30;
  }

  // --- Footer: thank-you note + shop name / address / phone ---
  const shopName = opts.settings?.shopName || "Netro Traders";
  const phone = opts.settings?.phone || "01781989898";
  const address = opts.settings?.address || "Barhatta Road, opposite of Oasis Biam Laboratory School, Netrokona";

  const footerY = doc.page.height - margin - 44;
  doc
    .strokeColor(COLORS.border)
    .lineWidth(1)
    .moveTo(leftX, footerY)
    .lineTo(leftX + pageWidth, footerY)
    .stroke();
  doc.fontSize(9).font("Helvetica-Oblique").fillColor(COLORS.footer);
  doc.text("Thank you for your business.", leftX, footerY + 8, { width: pageWidth * 0.5 });
  doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.footerName);
  doc.text(shopName, leftX, footerY + 8, { width: pageWidth, align: "right" });
  doc.font("Helvetica").fontSize(8).fillColor(COLORS.footer);
  doc.text(address, leftX, doc.y + 1, { width: pageWidth, align: "right" });
  doc.text(`Phone Number: ${phone}`, leftX, doc.y + 1, { width: pageWidth, align: "right" });
  doc.text(`All amounts in ${currencyCode}`, leftX, doc.y + 1, { width: pageWidth, align: "right" });
  if (opts.settings?.invoiceFooter) {
    doc.text(opts.settings.invoiceFooter, leftX, doc.y + 1, { width: pageWidth, align: "right" });
  }

  doc.end();
  return done;
}

// Documents are handed to people standing in the shop; a timestamp in UTC would
// print the wrong calendar date for hours each evening. formatBusinessDateTime
// renders in the shop's own timezone instead.
const formatDateTime = formatBusinessDateTime;

export interface RecordPdfSummary {
  sales_count: number;
  purchases_count: number;
  sales_grand_total: number;
  purchases_grand_total: number;
  period_due_created: number;
  total_customer_due_outstanding: number;
  due_collection: number;
  cash_from_sales: number;
  investor_cash: number;
  bank_loan_cash: number;
  investment_cash: number;
  total_cash_in: number;
  cash_to_suppliers: number;
  expense_total: number;
  investment_repayments_total: number;
  refunds_total: number;
  total_cash_out: number;
  net_cash: number;
  cash_in_hand: number;
  returns_total: number;
  revenue: number;
  cost_of_goods_sold: number;
  gross_profit: number;
  interest_expense: number;
  net_profit: number;
  gross_margin_pct: number;
  net_margin_pct: number;
}

export interface BuildRecordPdfOptions {
  title: string;
  generatedAt: Date;
  summary: RecordPdfSummary;
  settings: { shopName?: string | null; phone?: string | null; address?: string | null; currency?: string | null } | null;
}

const money = (v: number) => withThousands(v.toFixed(2));

export async function buildRecordPdf(opts: BuildRecordPdfOptions): Promise<Buffer> {
  const margin = 20 * MM;
  const doc = new PDFDocument({ size: "A4", margin });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  const pageWidth = doc.page.width - margin * 2;
  const leftX = margin;
  const rightColX = margin + pageWidth * 0.55;
  const rightColWidth = pageWidth * 0.45;

  // --- Header: logo top-left, title/generated-at top-right ---
  const headerTop = margin;
  if (fs.existsSync(LOGO_PATH)) {
    doc.image(LOGO_PATH, leftX, headerTop, { width: 28 * MM, height: 10.8 * MM });
  }
  doc.fontSize(16).font("Helvetica-Bold").fillColor("#000000");
  // Titles like "Monthly Profit & Cash Flow — July 2026" wrap to two lines;
  // measure the rendered height so the timestamp never overlaps it.
  const titleHeight = doc.heightOfString(opts.title, { width: rightColWidth, align: "right" });
  doc.text(opts.title, rightColX, headerTop, { width: rightColWidth, align: "right" });
  doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
  doc.text(`Generated: ${formatDateTime(opts.generatedAt)}`, rightColX, headerTop + titleHeight + 4, {
    width: rightColWidth,
    align: "right",
  });

  let y = Math.max(headerTop + 10.8 * MM, headerTop + titleHeight + 18) + 20;
  doc
    .strokeColor(COLORS.border)
    .lineWidth(1)
    .moveTo(leftX, y)
    .lineTo(leftX + pageWidth, y)
    .stroke();
  y += 20;

  const s = opts.summary;
  const POS = "#0f766e";
  const NEG = "#b91c1c";

  // --- Headline: Net Profit (the number the owner actually wants) ---
  const heroHeight = 52;
  doc.roundedRect(leftX, y, pageWidth, heroHeight, 4).fillColor(COLORS.headerBg).fill();
  doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
  doc.text("NET PROFIT", leftX + 14, y + 10);
  doc.fontSize(20).font("Helvetica-Bold").fillColor(s.net_profit >= 0 ? POS : NEG);
  doc.text(money(s.net_profit), leftX + 14, y + 24);
  doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
  doc.text("NET CASH MOVEMENT", leftX + pageWidth * 0.55, y + 10, { width: pageWidth * 0.45 - 14, align: "right" });
  doc.fontSize(20).font("Helvetica-Bold").fillColor(s.net_cash >= 0 ? POS : NEG);
  doc.text(money(s.net_cash), leftX + pageWidth * 0.55, y + 24, { width: pageWidth * 0.45 - 14, align: "right" });
  y += heroHeight + 20;

  /** Renders a titled box of label/value rows with an emphasized total row. */
  function section(
    title: string,
      rows: { label: string; value: number; sign?: "+" | "-"; muted?: boolean }[],
    total: { label: string; value: number; color?: string },
    boxX: number,
    boxWidth: number,
    boxY: number
  ): number {
    doc.fontSize(10.5).font("Helvetica-Bold").fillColor("#111111");
    doc.text(title, boxX, boxY);
    const innerTop = boxY + 16;
    const rowH = 17;
    const boxH = 12 + rows.length * rowH + 10 + 20;
    doc.roundedRect(boxX, innerTop, boxWidth, boxH, 4).strokeColor(COLORS.border).lineWidth(1).stroke();
    let ry = innerTop + 11;
    for (const row of rows) {
      doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
      doc.text(row.label, boxX + 12, ry, { width: boxWidth * 0.58 });
      doc.font("Helvetica-Bold").fillColor(row.muted ? COLORS.footer : row.sign === "-" ? NEG : POS);
      // `sign` states which direction the row means (outflow/inflow), not the
      // literal sign of `value` — callers pass a positive magnitude. Normalize
      // to the signed amount and let money() print its own "-"; unconditionally
      // prefixing "-" on top of a value that could itself be negative (a refund
      // inside an "expenses" list, say) produced "--500.00".
      const signedValue = row.sign === "-" ? -Math.abs(row.value) : row.sign === "+" ? Math.abs(row.value) : row.value;
      const text = row.sign === "+" && signedValue >= 0 ? `+${money(signedValue)}` : money(signedValue);
      doc.text(text, boxX + boxWidth * 0.58, ry, {
        width: boxWidth * 0.42 - 12,
        align: "right",
      });
      ry += rowH;
    }
    ry += 4;
    doc
      .strokeColor(COLORS.headerText)
      .lineWidth(0.75)
      .moveTo(boxX + 12, ry)
      .lineTo(boxX + boxWidth - 12, ry)
      .stroke();
    ry += 6;
    doc.fontSize(10.5).font("Helvetica-Bold").fillColor("#111111");
    doc.text(total.label, boxX + 12, ry, { width: boxWidth * 0.58 });
    doc.fillColor(total.color ?? "#111111");
    doc.text(money(total.value), boxX + boxWidth * 0.58, ry, { width: boxWidth * 0.42 - 12, align: "right" });
    return innerTop + boxH;
  }

  // --- Two-column cash flow: incoming vs outgoing ---
  const colGap = 12;
  const colWidth = (pageWidth - colGap) / 2;

  const inRows: { label: string; value: number; sign?: "+" | "-" }[] = [
    { label: "Sales collections", value: s.cash_from_sales, sign: "+" },
  ];
  if (s.investor_cash > 0) inRows.push({ label: "Investor equity", value: s.investor_cash, sign: "+" });
  if (s.bank_loan_cash > 0) inRows.push({ label: "Bank loan received", value: s.bank_loan_cash, sign: "+" });

  const outRows: { label: string; value: number; sign?: "+" | "-" }[] = [
    { label: "Supplier payments", value: s.cash_to_suppliers, sign: "-" },
    { label: "Expenses paid", value: s.expense_total, sign: "-" },
  ];
  if (s.investment_repayments_total > 0) {
    outRows.push({ label: "Investment repayments", value: s.investment_repayments_total, sign: "-" });
  }
  if (s.refunds_total > 0) {
    outRows.push({ label: "Customer refunds", value: s.refunds_total, sign: "-" });
  }

  const inBottom = section(
    "Incoming Cash Flow",
    inRows,
    { label: "Total In", value: s.total_cash_in, color: POS },
    leftX,
    colWidth,
    y
  );
  const outBottom = section(
    "Outgoing Cash Flow",
    outRows,
    { label: "Total Out", value: s.total_cash_out, color: NEG },
    leftX + colWidth + colGap,
    colWidth,
    y
  );
  y = Math.max(inBottom, outBottom) + 12;

  // --- Cash in hand: a till figure for this period, not the whole business's
  // net position — cash collected from customers minus cash paid out ---
  const cashStripHeight = 30;
  doc.roundedRect(leftX, y, pageWidth, cashStripHeight, 4).strokeColor(COLORS.border).lineWidth(1).stroke();
  doc.fontSize(9).font("Helvetica").fillColor(COLORS.footer);
  doc.text("Cash in Hand (cash collected minus cash paid out, this period)", leftX + 12, y + 10, { width: pageWidth * 0.58 });
  doc.fontSize(11).font("Helvetica-Bold").fillColor(s.cash_in_hand >= 0 ? POS : NEG);
  doc.text(money(s.cash_in_hand), leftX + pageWidth * 0.58, y + 9, {
    width: pageWidth * 0.42 - 12,
    align: "right",
  });
  y += cashStripHeight + 22;

  // --- Profit & Loss (financing excluded: principal is not income) ---
  const pnlRows: { label: string; value: number; sign?: "+" | "-"; muted?: boolean }[] = [
    { label: "Revenue (goods sold)", value: s.revenue, sign: "+" },
    { label: "Cost of goods sold", value: s.cost_of_goods_sold, sign: "-" },
    { label: "Operating expenses", value: s.expense_total, sign: "-" },
  ];
  if (s.interest_expense > 0) {
    pnlRows.push({ label: "Loan interest (accrued)", value: s.interest_expense, sign: "-" });
  }
  const pnlBottom = section(
    "Profit & Loss",
    pnlRows,
    { label: "Net Profit", value: s.net_profit, color: s.net_profit >= 0 ? POS : NEG },
    leftX,
    pageWidth,
    y
  );
  y = pnlBottom + 10;

  doc.fontSize(8).font("Helvetica").fillColor(COLORS.footer);
  doc.text(
    `Gross profit ${money(s.gross_profit)} (${s.gross_margin_pct.toFixed(1)}% margin)  ·  ` +
      `Net margin ${s.net_margin_pct.toFixed(1)}%  ·  Total customer due ${money(s.total_customer_due_outstanding)}  ·  ` +
      `Due raised this period ${money(s.period_due_created)}  ·  Due collected ${money(s.due_collection)}` +
      (s.returns_total > 0 ? `  ·  Returns (already deducted from revenue) ${money(s.returns_total)}` : ""),
    leftX + 12,
    y,
    { width: pageWidth - 24 }
  );
  y = doc.y + 6;
  const recordCurrency = (opts.settings?.currency || "BDT").toUpperCase();
  doc.fontSize(7.5).font("Helvetica-Oblique").fillColor(COLORS.footer);
  doc.text(
    `All amounts in ${recordCurrency}. Investor equity and bank loan principal are financing, not earnings — ` +
      "they are excluded from profit and appear only in cash flow.",
    leftX + 12,
    y,
    { width: pageWidth - 24 }
  );
  y = doc.y + 24;

  // --- Footer: shop name / address / phone, bottom-right ---
  const shopName = opts.settings?.shopName || "Netro Traders";
  const phone = opts.settings?.phone || "01781989898";
  const address = opts.settings?.address || "Barhatta Road, opposite of Oasis Biam Laboratory School, Netrokona";

  doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.footerName);
  doc.text(shopName, leftX, y, { width: pageWidth, align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor(COLORS.footer);
  doc.text(address, leftX, doc.y + 2, { width: pageWidth, align: "right" });
  doc.text(`Phone Number: ${phone}`, leftX, doc.y + 2, { width: pageWidth, align: "right" });

  doc.end();
  return done;
}
