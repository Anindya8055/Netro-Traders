import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired } from "../middleware/auth";
import { serializeSale } from "../serializers";
import { wrapAsync } from "../utils/wrapAsync";
import { toNumber } from "../utils/money";
import { computeCashInHand, computeRecords } from "./reports";
import {
  getReturnsGoodsValueByDay,
  getReturnsGoodsValueByMonth,
  getReturnsTotalsByProduct,
} from "../utils/returns";
import { resolveBusinessPeriod, parseBusinessDay, type BusinessPeriod } from "../utils/businessTime";

export const dashboardRouter = Router();

type SummaryPeriod = BusinessPeriod | "custom";

/** The owner's daily/monthly/yearly business record. A thin wrapper over the
 * same computeRecords the Reports page uses, so the headline figures on the
 * dashboard can never drift from the full report. */
dashboardRouter.get(
  "/business-summary",
  // Matches /reports/records, which this wraps — the same P&L, margins and
  // cash-in-hand figures shouldn't be reachable through one route and gated
  // on the other.
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const period = String(req.query.period ?? "today") as SummaryPeriod;

    if (period === "custom") {
      const fromRaw = req.query.date_from as string | undefined;
      const toRaw = req.query.date_to as string | undefined;
      // A "YYYY-MM-DD" names a business day in the shop's timezone, not a UTC
      // day; anything else is honoured as the exact instant it states.
      const fromDay = fromRaw ? parseBusinessDay(fromRaw) : undefined;
      const toDay = toRaw ? parseBusinessDay(toRaw) : undefined;
      const dateFrom = fromRaw ? fromDay?.start ?? new Date(fromRaw) : undefined;
      const dateTo = toRaw ? toDay?.end ?? new Date(toRaw) : undefined;
      if ((dateFrom && Number.isNaN(dateFrom.getTime())) || (dateTo && Number.isNaN(dateTo.getTime()))) {
        return res.status(400).json({ error: "Invalid date_from or date_to" });
      }
      return res.json(await computeRecords(dateFrom, dateTo));
    }

    if (!["today", "week", "month", "year"].includes(period)) {
      return res.status(400).json({ error: "Unknown period" });
    }

    const [from, to] = resolveBusinessPeriod(period);
    res.json(await computeRecords(from, to));
  })
);

dashboardRouter.get(
  "/summary",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    // Use items_total (not grand_total) — grand_total bakes in whatever due
    // was carried forward from a customer's prior invoice, so summing it
    // across invoices double-counts that debt instead of measuring revenue.
    // Bounds are the shop's business day, not the UTC day — otherwise a sale
    // made this evening could fall outside "today" until UTC catches up.
    const [todayStart, todayEnd] = resolveBusinessPeriod("today");
    const [monthStart, monthEnd] = resolveBusinessPeriod("month");

    // These seven queries are independent of each other, so run them
    // concurrently rather than paying seven sequential round-trips — this
    // endpoint's latency used to be their sum instead of their max.
    const [
      totalProducts,
      stockValueRows,
      todayAgg,
      monthAgg,
      lowStockCount,
      outOfStockCount,
      cashInHand,
    ] = await Promise.all([
      prisma.product.count({ where: { isActive: true } }),
      prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>(
        Prisma.sql`SELECT COALESCE(SUM(current_stock * purchase_price), 0) as total FROM products WHERE is_active = 1`
      ),
      prisma.sale.aggregate({
        where: { createdAt: { gte: todayStart, lte: todayEnd }, status: "COMPLETED" },
        _sum: { itemsTotal: true },
      }),
      prisma.sale.aggregate({
        where: { createdAt: { gte: monthStart, lte: monthEnd }, status: "COMPLETED" },
        _sum: { itemsTotal: true },
      }),
      prisma.$queryRaw<{ count: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) as count FROM products WHERE is_active = 1 AND current_stock > 0 AND current_stock <= minimum_stock`
      ),
      prisma.product.count({ where: { isActive: true, currentStock: { lte: 0 } } }),
      // All-time cumulative balance as of right now, matching the
      // business-summary endpoint's definition of this same figure.
      computeCashInHand(),
    ]);
    const stockValue = toNumber(stockValueRows[0]?.total ?? 0);

    res.json({
      total_products: totalProducts,
      total_stock_value: stockValue,
      today_sales: toNumber(todayAgg._sum.itemsTotal ?? 0),
      monthly_sales: toNumber(monthAgg._sum.itemsTotal ?? 0),
      low_stock_items: Number(lowStockCount[0]?.count ?? 0),
      out_of_stock_items: outOfStockCount,
      cash_in_hand: cashInHand.toNumber(),
    });
  })
);

dashboardRouter.get(
  "/sales-overview",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    // RETURNED is included alongside COMPLETED so a fully-returned sale's day
    // still carries its original total, to be netted per-day below against
    // that same day's returns — mirrors computeRecords.
    const [rows, returnsByDay] = await Promise.all([
      prisma.$queryRaw<{ day: Date; total: Prisma.Decimal }[]>(
        Prisma.sql`SELECT DATE(created_at) as day, SUM(items_total) as total FROM sales WHERE created_at >= ${since} AND status IN ('COMPLETED', 'RETURNED') GROUP BY DATE(created_at) ORDER BY day`
      ),
      getReturnsGoodsValueByDay(since),
    ]);
    res.json({
      items: rows.map((r) => {
        const date = r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day);
        const returned = returnsByDay.get(date)?.toNumber() ?? 0;
        return { date, total: toNumber(r.total) - returned };
      }),
    });
  })
);

dashboardRouter.get(
  "/monthly-revenue",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const [rows, returnsByMonth] = await Promise.all([
      prisma.$queryRaw<{ month: string; total: Prisma.Decimal }[]>(
        Prisma.sql`SELECT DATE_FORMAT(created_at, '%Y-%m') as month, SUM(items_total) as total FROM sales WHERE created_at >= ${since} AND status IN ('COMPLETED', 'RETURNED') GROUP BY month ORDER BY month`
      ),
      getReturnsGoodsValueByMonth(since),
    ]);
    res.json({
      items: rows.map((r) => {
        const returned = returnsByMonth.get(r.month)?.toNumber() ?? 0;
        return { month: r.month, total: toNumber(r.total) - returned };
      }),
    });
  })
);

dashboardRouter.get(
  "/top-products",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    // This query is all-time (no date window on the surrounding endpoint), so
    // returns are netted the same way, all-time — mirrors /reports/profit's
    // per-product netting. RETURNED sales are included alongside COMPLETED so
    // a fully-returned sale's lines are still aggregated in here, to be
    // netted per-product below against that same return.
    //
    // LIMIT is dropped from the SQL and reapplied in JS after netting: taking
    // the top 10 by raw (pre-return) quantity first could keep a heavily
    // returned product in the list (or drop one that only looks small before
    // its return is subtracted), so the ranking has to happen after netting.
    const [rows, returnsByProduct] = await Promise.all([
      prisma.$queryRaw<
        { product_id: number; name: string; quantity_sold: Prisma.Decimal; revenue: Prisma.Decimal }[]
      >(
        Prisma.sql`
          SELECT si.product_id as product_id, p.name as name, SUM(si.quantity) as quantity_sold, SUM(si.total) as revenue
          FROM sale_items si
          JOIN products p ON p.id = si.product_id
          JOIN sales s ON s.id = si.sale_id
          WHERE s.status IN ('COMPLETED', 'RETURNED')
          GROUP BY si.product_id, p.name
        `
      ),
      getReturnsTotalsByProduct(),
    ]);

    const items = rows
      .map((r) => {
        const ret = returnsByProduct.get(r.product_id);
        return {
          product_id: r.product_id,
          name: r.name,
          quantity_sold: toNumber(r.quantity_sold) - (ret?.quantity.toNumber() ?? 0),
          revenue: toNumber(r.revenue) - (ret?.goodsValue.toNumber() ?? 0),
        };
      })
      .sort((a, b) => b.quantity_sold - a.quantity_sold)
      .slice(0, 10);

    res.json({ items });
  })
);

dashboardRouter.get(
  "/inventory-distribution",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const rows = await prisma.product.groupBy({
      by: ["categoryId"],
      where: { isActive: true },
      _sum: { currentStock: true },
    });
    const categories = await prisma.category.findMany();
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
    res.json({
      items: rows.map((r) => ({
        category: categoryMap.get(r.categoryId) ?? "Unknown",
        stock: toNumber(r._sum.currentStock ?? 0),
      })),
    });
  })
);

dashboardRouter.get(
  "/recent-sales",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const sales = await prisma.sale.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { items: true, customer: true, createdBy: true },
    });
    res.json({ items: sales.map((s) => serializeSale(s, false)) });
  })
);

dashboardRouter.get(
  "/low-stock",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const rows = await prisma.$queryRaw<{ id: number }[]>(
      Prisma.sql`SELECT id FROM products WHERE is_active = 1 AND current_stock <= minimum_stock ORDER BY current_stock LIMIT 10`
    );
    const ids = rows.map((r) => r.id);
    const products = await prisma.product.findMany({
      where: { id: { in: ids } },
      include: { category: true, unit: true, supplier: true },
    });
    // Preserve the DB-determined (current_stock ASC) ordering.
    const order = new Map(ids.map((id, idx) => [id, idx]));
    products.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    const { serializeProduct } = await import("../serializers");
    res.json({ items: products.map(serializeProduct) });
  })
);
