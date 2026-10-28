import { prisma } from "../prisma";
import { businessDateString } from "./businessTime";

/** Generates a sequential, date-scoped document number, e.g. SL-20260715-0001.
 * Uses the highest existing sequence number for today (not a row count) so
 * it stays correct even if an earlier document in the sequence was deleted.
 * The date is the shop's business day, not the UTC day — otherwise a document
 * created after 18:00 local would be numbered under tomorrow's date. */
export async function generateInvoiceNo(
  prefix: "SL" | "PO" | "RT",
  model: "sale" | "purchase" | "saleReturn"
): Promise<string> {
  const todayStr = businessDateString(new Date()).replace(/-/g, "");
  const likePattern = `${prefix}-${todayStr}-%`;

  const rows =
    model === "sale"
      ? await prisma.sale.findMany({
          where: { invoiceNo: { startsWith: `${prefix}-${todayStr}-` } },
          select: { invoiceNo: true },
        })
      : model === "purchase"
        ? await prisma.purchase.findMany({
            where: { invoiceNo: { startsWith: `${prefix}-${todayStr}-` } },
            select: { invoiceNo: true },
          })
        : await prisma.saleReturn.findMany({
            where: { returnNo: { startsWith: `${prefix}-${todayStr}-` } },
            select: { returnNo: true },
          });
  void likePattern; // documents the equivalent SQL LIKE pattern above

  let maxSeq = 0;
  for (const row of rows) {
    const no = "invoiceNo" in row ? row.invoiceNo : row.returnNo;
    const parts = no.split("-");
    const seqPart = parseInt(parts[parts.length - 1], 10);
    if (Number.isFinite(seqPart)) {
      maxSeq = Math.max(maxSeq, seqPart);
    }
  }
  const seq = String(maxSeq + 1).padStart(4, "0");
  return `${prefix}-${todayStr}-${seq}`;
}
