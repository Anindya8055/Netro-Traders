import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";

/** Shared netting core for `SaleReturn`/`SaleReturnItem` rows: every read
 * endpoint that reports sales figures must subtract returns the same way
 * `computeRecords` in `reports.ts` does, or a returned sale shows its full
 * original figures in one place and its netted figures in another. Callers
 * pick the grouping shape they need (a flat total, or a per-key breakdown)
 * on top of this one query. */

export interface ReturnsTotals {
  goodsValue: Prisma.Decimal;
  cogs: Prisma.Decimal;
  quantity: Prisma.Decimal;
}

const zeroTotals = (): ReturnsTotals => ({
  goodsValue: new Prisma.Decimal(0),
  cogs: new Prisma.Decimal(0),
  quantity: new Prisma.Decimal(0),
});

/** Flat sum of goods value (and, where item rows are fetched, COGS) across
 * every `SaleReturn` whose `createdAt` falls in the given range. */
export async function getReturnsTotals(dateFrom?: Date, dateTo?: Date): Promise<ReturnsTotals> {
  const createdAtFilter =
    dateFrom || dateTo ? { ...(dateFrom && { gte: dateFrom }), ...(dateTo && { lte: dateTo }) } : undefined;

  const saleReturns = await prisma.saleReturn.findMany({
    where: createdAtFilter ? { createdAt: createdAtFilter } : {},
    select: {
      goodsValue: true,
      items: { select: { quantity: true, unitCost: true } },
    },
  });

  return saleReturns.reduce((acc, r) => {
    acc.goodsValue = acc.goodsValue.plus(r.goodsValue);
    acc.cogs = acc.cogs.plus(
      r.items.reduce((isum, item) => isum.plus(new Prisma.Decimal(item.quantity).times(item.unitCost)), new Prisma.Decimal(0))
    );
    acc.quantity = acc.quantity.plus(
      r.items.reduce((isum, item) => isum.plus(item.quantity), new Prisma.Decimal(0))
    );
    return acc;
  }, zeroTotals());
}

/** Per-product breakdown of returned goods value and COGS, for endpoints
 * (like `/reports/profit` and `/dashboard/top-products`) that group sales by
 * product and so must net returns against the same key. */
export async function getReturnsTotalsByProduct(
  dateFrom?: Date,
  dateTo?: Date
): Promise<Map<number, ReturnsTotals>> {
  const createdAtFilter =
    dateFrom || dateTo ? { ...(dateFrom && { gte: dateFrom }), ...(dateTo && { lte: dateTo }) } : undefined;

  const items = await prisma.saleReturnItem.findMany({
    where: createdAtFilter ? { saleReturn: { createdAt: createdAtFilter } } : {},
    select: { productId: true, quantity: true, unitCost: true, unitPrice: true },
  });

  const byProduct = new Map<number, ReturnsTotals>();
  for (const item of items) {
    const acc = byProduct.get(item.productId) ?? zeroTotals();
    acc.goodsValue = acc.goodsValue.plus(new Prisma.Decimal(item.quantity).times(item.unitPrice));
    acc.cogs = acc.cogs.plus(new Prisma.Decimal(item.quantity).times(item.unitCost));
    acc.quantity = acc.quantity.plus(item.quantity);
    byProduct.set(item.productId, acc);
  }
  return byProduct;
}

/** Per-customer breakdown of returned goods value, for `/reports/customers`
 * and `/customers/:id` which report `total_purchased` per customer. */
export async function getReturnsGoodsValueByCustomer(
  dateFrom?: Date,
  dateTo?: Date
): Promise<Map<number, Prisma.Decimal>> {
  const createdAtFilter =
    dateFrom || dateTo ? { ...(dateFrom && { gte: dateFrom }), ...(dateTo && { lte: dateTo }) } : undefined;

  const grouped = await prisma.saleReturn.groupBy({
    by: ["customerId"],
    where: {
      customerId: { not: null },
      ...(createdAtFilter && { createdAt: createdAtFilter }),
    },
    _sum: { goodsValue: true },
  });

  const byCustomer = new Map<number, Prisma.Decimal>();
  for (const g of grouped) {
    if (g.customerId == null) continue;
    byCustomer.set(g.customerId, new Prisma.Decimal(g._sum.goodsValue ?? 0));
  }
  return byCustomer;
}

/** Per-day (`YYYY-MM-DD`, business-day agnostic — matches the `DATE()` SQL
 * grouping already used by `/dashboard/sales-overview`) breakdown of returned
 * goods value. */
export async function getReturnsGoodsValueByDay(since: Date): Promise<Map<string, Prisma.Decimal>> {
  const rows = await prisma.$queryRaw<{ day: Date; total: Prisma.Decimal }[]>(
    Prisma.sql`SELECT DATE(created_at) as day, SUM(goods_value) as total FROM sale_returns WHERE created_at >= ${since} GROUP BY DATE(created_at)`
  );
  const byDay = new Map<string, Prisma.Decimal>();
  for (const r of rows) {
    const key = r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day);
    byDay.set(key, new Prisma.Decimal(r.total ?? 0));
  }
  return byDay;
}

/** Per-month (`YYYY-MM`) breakdown of returned goods value, for
 * `/dashboard/monthly-revenue`. */
export async function getReturnsGoodsValueByMonth(since: Date): Promise<Map<string, Prisma.Decimal>> {
  const rows = await prisma.$queryRaw<{ month: string; total: Prisma.Decimal }[]>(
    Prisma.sql`SELECT DATE_FORMAT(created_at, '%Y-%m') as month, SUM(goods_value) as total FROM sale_returns WHERE created_at >= ${since} GROUP BY month`
  );
  const byMonth = new Map<string, Prisma.Decimal>();
  for (const r of rows) {
    byMonth.set(r.month, new Prisma.Decimal(r.total ?? 0));
  }
  return byMonth;
}
