import { Router } from "express";
import { Prisma, InvestmentType, RepaymentType } from "@prisma/client";
import { prisma } from "../prisma";
import { rolesRequired, loginRequired } from "../middleware/auth";
import { serializeSale, serializePurchase, serializeProduct } from "../serializers";
import { wrapAsync } from "../utils/wrapAsync";
import { toNumber } from "../utils/money";
import { buildRecordPdf } from "../utils/pdf";
import { getSettingsOrDefault } from "../utils/settings";
import { parseBusinessDay } from "../utils/businessTime";
import { getReturnsTotals, getReturnsTotalsByProduct, getReturnsGoodsValueByCustomer } from "../utils/returns";

export const reportsRouter = Router();

/** A `YYYY-MM-DD` from the client names a day in the shop's timezone, not a UTC
 * day. Resolving it as UTC shifted every window six hours out of step with the
 * trading day, so a report for "today" answered with part of yesterday. Anything
 * carrying an explicit time is honoured as the exact instant it states. */
function parseDateRange(req: { query: Record<string, unknown> }): { dateFrom?: Date; dateTo?: Date } {
  const dateFromRaw = req.query.date_from as string | undefined;
  const dateToRaw = req.query.date_to as string | undefined;
  let dateFrom: Date | undefined;
  let dateTo: Date | undefined;

  if (dateFromRaw) {
    const day = parseBusinessDay(dateFromRaw);
    dateFrom = day ? day.start : new Date(dateFromRaw);
  }
  if (dateToRaw) {
    const day = parseBusinessDay(dateToRaw);
    // A bare date means the whole of that day, through to its final millisecond.
    dateTo = day ? day.end : new Date(dateToRaw);
  }

  if (dateFrom && Number.isNaN(dateFrom.getTime())) dateFrom = undefined;
  if (dateTo && Number.isNaN(dateTo.getTime())) dateTo = undefined;
  return { dateFrom, dateTo };
}

/** The sales and purchases reports both need the *live* balance owed by the
 * parties that appear in the listing. Sharing one helper keeps the two from
 * drifting apart as the ledger rules change.
 *
 * A supplier's `previousDue` can go negative (credit, from an advance or an
 * overpayment) — see the purchases POST route. That credit belongs only to
 * that one supplier and must never be netted against a *different*
 * supplier's balance, or a $2,000 credit with one supplier would silently
 * mask a $2,000 debt owed to another. So this sums each party's balance
 * floored at zero, not the raw column — a per-party aggregate, not a single
 * combined ledger. */
async function sumLivePartyDue(party: "customer" | "supplier", ids: number[]): Promise<number> {
  if (ids.length === 0) return 0;
  const rows =
    party === "customer"
      ? await prisma.customer.findMany({ where: { id: { in: ids } }, select: { previousDue: true } })
      : await prisma.supplier.findMany({ where: { id: { in: ids } }, select: { previousDue: true } });
  return rows.reduce((sum, r) => sum + Math.max(0, toNumber(r.previousDue)), 0);
}

reportsRouter.get(
  "/sales",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const { dateFrom, dateTo } = parseDateRange(req);
    // RETURNED is included alongside COMPLETED, mirroring computeRecords: a
    // fully-returned sale must still be counted so its return can net against
    // it below, rather than vanishing from both sides of the report at once.
    const where: Prisma.SaleWhereInput = { status: { in: ["COMPLETED", "RETURNED"] } };
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = dateFrom;
      if (dateTo) where.createdAt.lte = dateTo;
    }
    const [sales, returnsTotals] = await Promise.all([
      prisma.sale.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { items: true, customer: true, createdBy: true },
      }),
      getReturnsTotals(dateFrom, dateTo),
    ]);

    const dueCollection = sales
      .filter((s) => s.items.length === 0 && toNumber(s.previousDue) > 0)
      .reduce((sum, s) => sum + toNumber(s.amountPaid), 0);

    const customerIds = [...new Set(sales.map((s) => s.customerId).filter((id): id is number => id != null))];
    const customersLiveOutstandingDue = await sumLivePartyDue("customer", customerIds);

    const totals = {
      count: sales.length,
      subtotal: sales.reduce((s, x) => s + toNumber(x.subtotal), 0),
      discount_total: sales.reduce((s, x) => s + toNumber(x.discountTotal), 0),
      vat_total: sales.reduce((s, x) => s + toNumber(x.vatTotal), 0),
      // A live balance owed right now by the customers in this listing — not a
      // sum of due generated inside the reporting period.
      customers_live_outstanding_due: customersLiveOutstandingDue,
      due_collection: dueCollection,
      // Returned goods value is subtracted at the price they were sold at,
      // same as computeRecords.revenue, so this figure agrees with /records.
      grand_total: sales.reduce((s, x) => s + toNumber(x.itemsTotal), 0) - returnsTotals.goodsValue.toNumber(),
    };
    res.json({ items: sales.map((s) => serializeSale(s, false)), totals });
  })
);

reportsRouter.get(
  "/purchases",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const { dateFrom, dateTo } = parseDateRange(req);
    // Cancelled purchases are excluded so the money totals below match the
    // sales report, which has always filtered to completed invoices.
    const where: Prisma.PurchaseWhereInput = { status: "COMPLETED" };
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = dateFrom;
      if (dateTo) where.createdAt.lte = dateTo;
    }
    const purchases = await prisma.purchase.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { items: true, supplier: true, createdBy: true },
    });

    const supplierIds = [...new Set(purchases.map((p) => p.supplierId).filter((id): id is number => id != null))];
    // Payables owed to suppliers, not receivables — named to mirror the customer
    // side on /reports/sales so the two can never be confused at a call site.
    const suppliersLiveOutstandingDue = await sumLivePartyDue("supplier", supplierIds);

    const totals = {
      count: purchases.length,
      subtotal: purchases.reduce((s, x) => s + toNumber(x.subtotal), 0),
      discount_total: purchases.reduce((s, x) => s + toNumber(x.discountTotal), 0),
      vat_total: purchases.reduce((s, x) => s + toNumber(x.vatTotal), 0),
      suppliers_live_outstanding_due: suppliersLiveOutstandingDue,
      grand_total: purchases.reduce((s, x) => s + toNumber(x.itemsTotal), 0),
    };
    res.json({ items: purchases.map((p) => serializePurchase(p, false)), totals });
  })
);

reportsRouter.get(
  "/inventory",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: { category: true, unit: true, supplier: true },
    });
    const totalValue = products.reduce((sum, p) => sum + toNumber(p.currentStock) * toNumber(p.purchasePrice), 0);
    res.json({
      items: products.map(serializeProduct),
      totals: { total_stock_value: totalValue, count: products.length },
    });
  })
);

reportsRouter.get(
  "/suppliers",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (_req, res) => {
    // Two queries total (list + one grouped aggregate), not one per supplier —
    // a per-row aggregate turns into N+1 round trips as the party list grows.
    const [suppliers, grouped] = await Promise.all([
      prisma.supplier.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
      prisma.purchase.groupBy({
        by: ["supplierId"],
        where: { status: "COMPLETED" },
        _count: { id: true },
        _sum: { itemsTotal: true },
      }),
    ]);
    const statsBySupplier = new Map(grouped.map((g) => [g.supplierId, g]));
    res.json({
      items: suppliers.map((s) => {
        const agg = statsBySupplier.get(s.id);
        return {
          supplier_id: s.id,
          name: s.name,
          purchase_count: agg?._count.id ?? 0,
          total_purchased: toNumber(agg?._sum.itemsTotal ?? 0),
        };
      }),
    });
  })
);

reportsRouter.get(
  "/customers",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (_req, res) => {
    const [customers, grouped, returnsByCustomer] = await Promise.all([
      prisma.customer.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
      // Mirrors the supplier report above: a cancelled sale has been reversed
      // out of stock and due, so it must not still count toward what a customer
      // has bought from us. RETURNED is included so a fully-returned sale's
      // total can still be netted below rather than disappearing outright.
      prisma.sale.groupBy({
        by: ["customerId"],
        where: { status: { in: ["COMPLETED", "RETURNED"] } },
        _count: { id: true },
        _sum: { itemsTotal: true },
      }),
      getReturnsGoodsValueByCustomer(),
    ]);
    const statsByCustomer = new Map(grouped.map((g) => [g.customerId, g]));
    res.json({
      items: customers.map((c) => {
        const agg = statsByCustomer.get(c.id);
        const returned = returnsByCustomer.get(c.id)?.toNumber() ?? 0;
        return {
          customer_id: c.id,
          name: c.name,
          sale_count: agg?._count.id ?? 0,
          total_purchased: toNumber(agg?._sum.itemsTotal ?? 0) - returned,
        };
      }),
    });
  })
);

reportsRouter.get(
  "/profit",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const { dateFrom, dateTo } = parseDateRange(req);
    // RETURNED is included alongside COMPLETED so a fully-returned sale's
    // lines are still aggregated in, to be netted against that same return
    // below — mirrors computeRecords.
    const where: Prisma.SaleWhereInput = { status: { in: ["COMPLETED", "RETURNED"] } };
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = dateFrom;
      if (dateTo) where.createdAt.lte = dateTo;
    }
    const sales = await prisma.sale.findMany({ where, select: { id: true } });
    const saleIds = sales.map((s) => s.id);

    // groupBy can't multiply two columns (quantity * unit_cost), and COGS must
    // come from the per-line cost snapshot rather than the product's current
    // purchase price, so aggregate the raw lines per product in JS instead.
    const [saleItems, returnsByProduct] = await Promise.all([
      saleIds.length === 0
        ? Promise.resolve([])
        : prisma.saleItem.findMany({
            where: { saleId: { in: saleIds } },
            select: { productId: true, quantity: true, unitCost: true, total: true },
          }),
      // Returns are fetched via their parent SaleReturn.createdAt, on the same
      // date window, and netted per product — a per-aggregate approximation
      // would misattribute returns of one product against another's revenue.
      getReturnsTotalsByProduct(dateFrom, dateTo),
    ]);

    const perProduct = new Map<number, { quantity: Prisma.Decimal; revenue: Prisma.Decimal; cost: Prisma.Decimal }>();
    for (const item of saleItems) {
      const acc =
        perProduct.get(item.productId) ??
        { quantity: new Prisma.Decimal(0), revenue: new Prisma.Decimal(0), cost: new Prisma.Decimal(0) };
      acc.quantity = acc.quantity.plus(item.quantity);
      acc.revenue = acc.revenue.plus(item.total);
      acc.cost = acc.cost.plus(new Prisma.Decimal(item.quantity).times(item.unitCost));
      perProduct.set(item.productId, acc);
    }
    // Net each product's returned goods value/COGS out of its revenue/cost
    // before profit is derived, so a product with no remaining net sales in
    // the window (fully returned) still surfaces at zero rather than showing
    // its pre-return figures.
    for (const [productId, ret] of returnsByProduct) {
      const acc =
        perProduct.get(productId) ??
        { quantity: new Prisma.Decimal(0), revenue: new Prisma.Decimal(0), cost: new Prisma.Decimal(0) };
      acc.quantity = acc.quantity.minus(ret.quantity);
      acc.revenue = acc.revenue.minus(ret.goodsValue);
      acc.cost = acc.cost.minus(ret.cogs);
      perProduct.set(productId, acc);
    }

    const productIds = [...perProduct.keys()];
    const products = await prisma.product.findMany({ where: { id: { in: productIds } } });
    const productMap = new Map(products.map((p) => [p.id, p]));

    let totalProfit = new Prisma.Decimal(0);
    const items = [...perProduct.entries()].map(([productId, acc]) => {
      const product = productMap.get(productId);
      const profit = acc.revenue.minus(acc.cost);
      totalProfit = totalProfit.plus(profit);
      return {
        product_id: productId,
        name: product ? product.name : null,
        quantity_sold: acc.quantity.toNumber(),
        revenue: acc.revenue.toNumber(),
        cost: acc.cost.toNumber(),
        profit: profit.toNumber(),
      };
    });

    res.json({ items, totals: { total_profit: totalProfit.toNumber() } });
  })
);

/** Loan interest hits the P&L on a cash basis, not accrued: it only counts
 * as an expense once an INTEREST-type repayment is actually recorded against
 * the loan (via the investment repayment flow), for whatever period that
 * repayment falls in. The shop pays installments monthly and records them
 * itself at that time — there's no running daily accrual to estimate. */

/** "Cash in hand" is the owner's running total of money the business actually
 * holds, as of `periodEnd` — every taka in, since the day the shop opened,
 * minus every taka out. This is deliberately an all-time cumulative balance,
 * not scoped to whatever period tab (Today/Week/Month/Year) it's shown
 * alongside — a shop that started with a bank loan and investor capital and
 * has since made purchases, sales and paid expenses wants to know "how much
 * do I have right now," not "what moved in the selected window" (that
 * narrower flow question is Net Cash, reported separately).
 *
 * All payment methods are folded in (cash, card, bank transfer, mobile
 * banking, cheque) — for a small shop without a separate bank ledger in this
 * system, money received or paid by any method is equally part of what the
 * business holds.
 *
 * In:  sales collected (amount_paid) + investor capital + bank loan proceeds
 * Out: purchases paid (amount_paid) + expenses + investment repayments + refunds
 */
export async function computeCashInHand(periodEnd: Date = new Date()): Promise<Prisma.Decimal> {
  const upTo = { lte: periodEnd };

  const [salesAgg, purchaseAgg, expenseAgg, refundAgg, investorAgg, bankLoanAgg, repaymentAgg, pettyCashTopUpAgg] =
    await Promise.all([
      // RETURNED is included alongside COMPLETED — a fully returned sale's
      // original payment genuinely arrived; its refund is subtracted
      // separately below via refundAgg.
      prisma.sale.aggregate({
        where: { status: { in: ["COMPLETED", "RETURNED"] }, createdAt: upTo },
        _sum: { amountPaid: true },
      }),
      // A cancelled purchase has been reversed — its payment is not money spent.
      prisma.purchase.aggregate({
        where: { status: "COMPLETED", createdAt: upTo },
        _sum: { amountPaid: true },
      }),
      // Petty-cash-funded expenses are excluded: that cash already left the
      // till when the fund was topped up (below), so counting it here too
      // would subtract it from Cash in Hand twice.
      prisma.expense.aggregate({
        where: { expenseDate: upTo, fundedByPettyCash: false },
        _sum: { amount: true },
      }),
      prisma.saleReturn.aggregate({ where: { createdAt: upTo }, _sum: { refundAmount: true } }),
      prisma.investment.aggregate({
        where: { type: InvestmentType.INVESTOR, investmentDate: upTo },
        _sum: { amount: true },
      }),
      prisma.investment.aggregate({
        where: { type: InvestmentType.BANK_LOAN, investmentDate: upTo },
        _sum: { amount: true },
      }),
      prisma.investmentRepayment.aggregate({ where: { repaymentDate: upTo }, _sum: { amount: true } }),
      // A top-up is the actual cash event — real money handed over to fund
      // the petty-cash pool, whether or not any of it has been spent yet.
      prisma.pettyCashTopUp.aggregate({ where: { date: upTo }, _sum: { amount: true } }),
    ]);

  const cashIn = new Prisma.Decimal(salesAgg._sum.amountPaid ?? 0)
    .plus(investorAgg._sum.amount ?? 0)
    .plus(bankLoanAgg._sum.amount ?? 0);
  const cashOut = new Prisma.Decimal(purchaseAgg._sum.amountPaid ?? 0)
    .plus(expenseAgg._sum.amount ?? 0)
    .plus(refundAgg._sum.refundAmount ?? 0)
    .plus(repaymentAgg._sum.amount ?? 0)
    .plus(pettyCashTopUpAgg._sum.amount ?? 0);
  return cashIn.minus(cashOut);
}

export async function computeRecords(dateFrom?: Date, dateTo?: Date) {
  const createdAtFilter =
    dateFrom || dateTo
      ? { ...(dateFrom && { gte: dateFrom }), ...(dateTo && { lte: dateTo }) }
      : undefined;

  const asOf = dateTo ?? new Date();

  const [
    sales,
    purchases,
    saleReturns,
    expenseAgg,
    cashExpenseAgg,
    pettyCashTopUpAgg,
    investorAgg,
    bankLoanAgg,
    interestRepaymentAgg,
    repaymentAgg,
    customerDueAgg,
    supplierDueRows,
    cashInHand,
  ] = await Promise.all([
    prisma.sale.findMany({
      // RETURNED must be included alongside COMPLETED here, not excluded: a
      // fully-returned sale's original revenue/cost/cash are still real
      // history, and they are netted to zero below by subtracting that same
      // sale's SaleReturn rows. Filtering the sale out at this stage while the
      // return is still counted separately double-subtracted it — the return
      // would net against nothing, understating revenue by the goods value a
      // second time. A CANCELLED sale is different: it was voided outright and
      // never became inventory-affecting revenue, so it stays excluded.
      where: { status: { in: ["COMPLETED", "RETURNED"] }, ...(createdAtFilter && { createdAt: createdAtFilter }) },
      select: {
        amountPaid: true,
        itemsTotal: true,
        amountDue: true,
        previousDue: true,
        items: {
          // COGS uses the per-line cost snapshot, so a later re-price of the
          // product cannot rewrite profit that was already earned.
          select: { quantity: true, total: true, unitCost: true },
        },
      },
    }),
    prisma.purchase.findMany({
      // Cancelled purchases are reversed out of stock and supplier due, so they
      // must not appear as spend either — mirrors the sale side above.
      where: { status: "COMPLETED", ...(createdAtFilter && { createdAt: createdAtFilter }) },
      select: { amountPaid: true, itemsTotal: true },
    }),
    prisma.saleReturn.findMany({
      where: createdAtFilter ? { createdAt: createdAtFilter } : {},
      select: {
        goodsValue: true,
        refundAmount: true,
        // COGS reversal uses the cost snapshot inherited from the original
        // sale item, not the product's current cost — mirrors the sale side.
        items: { select: { quantity: true, unitCost: true } },
      },
    }),
    // Every expense in the period, regardless of what funded it — the P&L
    // figure, since an expense reduces profit the same way no matter which
    // pocket paid for it.
    prisma.expense.aggregate({
      where: dateFrom || dateTo ? { expenseDate: createdAtFilter } : {},
      _sum: { amount: true },
    }),
    // Only the subset actually paid straight from the till — the Cash Flow
    // panel's "Expenses" outflow. Petty-cash-funded expenses are excluded
    // here because that cash already left when the fund was topped up.
    prisma.expense.aggregate({
      where: {
        fundedByPettyCash: false,
        ...(dateFrom || dateTo ? { expenseDate: createdAtFilter } : {}),
      },
      _sum: { amount: true },
    }),
    // The actual cash event for the petty-cash fund: money handed over to
    // stock it, whether or not it's been spent yet.
    prisma.pettyCashTopUp.aggregate({
      where: dateFrom || dateTo ? { date: createdAtFilter } : {},
      _sum: { amount: true },
    }),
    prisma.investment.aggregate({
      where: {
        type: InvestmentType.INVESTOR,
        ...(dateFrom || dateTo ? { investmentDate: createdAtFilter } : {}),
      },
      _sum: { amount: true },
    }),
    prisma.investment.aggregate({
      where: {
        type: InvestmentType.BANK_LOAN,
        ...(dateFrom || dateTo ? { investmentDate: createdAtFilter } : {}),
      },
      _sum: { amount: true },
    }),
    // Cash-basis interest expense: only repayments of type INTEREST that were
    // actually recorded within this period, not an accrual estimate.
    prisma.investmentRepayment.aggregate({
      where: { type: RepaymentType.INTEREST, ...(dateFrom || dateTo ? { repaymentDate: createdAtFilter } : {}) },
      _sum: { amount: true },
    }),
    prisma.investmentRepayment.aggregate({
      where: dateFrom || dateTo ? { repaymentDate: createdAtFilter } : {},
      _sum: { amount: true },
    }),
    // A balance, not a period flow — deliberately unfiltered by the date range.
    prisma.customer.aggregate({ where: { isActive: true }, _sum: { previousDue: true } }),
    // Same reasoning as customerDueAgg above: a live balance, not a period
    // flow. Fetched as rows (not a DB-side SUM) because a supplier's balance
    // can go negative — credit from an advance — and that credit must be
    // floored at zero per supplier before summing, or one supplier's credit
    // would silently cancel out a different supplier's real due.
    prisma.supplier.findMany({ where: { isActive: true }, select: { previousDue: true } }),
    // All-time as of this period's end (asOf), not scoped to dateFrom — cash
    // in hand is the running total the business holds, not a per-window flow.
    computeCashInHand(asOf),
  ]);

  // Sums stay in Decimal end-to-end and are converted exactly once, when the
  // response is built — accumulating in JS floats compounds rounding error
  // across every invoice in a long reporting period.
  const D = (v: Prisma.Decimal | number | null | undefined) => new Prisma.Decimal(v ?? 0);

  // --- Incoming cash ---
  const cashFromSales = sales.reduce((sum, s) => sum.plus(s.amountPaid), new Prisma.Decimal(0));
  const dueCollection = sales
    .filter((s) => s.items.length === 0 && D(s.previousDue).gt(0))
    .reduce((sum, s) => sum.plus(s.amountPaid), new Prisma.Decimal(0));
  const investorCash = D(investorAgg._sum.amount);
  const bankLoanCash = D(bankLoanAgg._sum.amount);
  const investmentCash = investorCash.plus(bankLoanCash);
  const totalCashIn = cashFromSales.plus(investmentCash);

  // --- Returns & refunds ---
  const returnsTotal = saleReturns.reduce((sum, r) => sum.plus(r.goodsValue), new Prisma.Decimal(0));
  const refundsTotal = saleReturns.reduce((sum, r) => sum.plus(r.refundAmount), new Prisma.Decimal(0));
  const returnsCogs = saleReturns.reduce(
    (sum, r) =>
      sum.plus(r.items.reduce((isum, item) => isum.plus(D(item.quantity).times(item.unitCost)), new Prisma.Decimal(0))),
    new Prisma.Decimal(0)
  );

  // --- Outgoing cash ---
  const cashToSuppliers = purchases.reduce((sum, p) => sum.plus(p.amountPaid), new Prisma.Decimal(0));
  // Every expense in the period — the P&L figure, unaffected by which pocket
  // (till or petty-cash fund) actually paid for it.
  const expenseTotal = D(expenseAgg._sum.amount);
  // Only the subset paid straight from the till — see cashExpenseAgg above.
  const cashExpenseTotal = D(cashExpenseAgg._sum.amount);
  const pettyCashTopUpTotal = D(pettyCashTopUpAgg._sum.amount);
  // Repaying an investor or the bank is real cash leaving the business, even
  // though the principal portion never touches profit.
  const investmentRepaymentsTotal = D(repaymentAgg._sum.amount);
  // A refund hands cash back to the customer — a real cash outflow, distinct
  // from the goods-value reduction to revenue below.
  const totalCashOut = cashToSuppliers
    .plus(cashExpenseTotal)
    .plus(pettyCashTopUpTotal)
    .plus(investmentRepaymentsTotal)
    .plus(refundsTotal);

  const netCash = totalCashIn.minus(totalCashOut);

  // --- Profit (financing deliberately excluded) ---
  // Revenue is items_total, never grand_total: grand_total folds in due
  // carried forward from a customer's earlier invoice, which is not new
  // revenue earned in this period. Returned goods reduce revenue at the price
  // they were sold at (goods_value), not the refund handed back in cash.
  const revenue = sales
    .reduce((sum, s) => sum.plus(s.itemsTotal), new Prisma.Decimal(0))
    .minus(returnsTotal);
  const costOfGoodsSold = sales
    .reduce(
      (sum, s) =>
        sum.plus(s.items.reduce((isum, item) => isum.plus(D(item.quantity).times(item.unitCost)), new Prisma.Decimal(0))),
      new Prisma.Decimal(0)
    )
    .minus(returnsCogs);
  const grossProfit = revenue.minus(costOfGoodsSold);
  const interestExpense = D(interestRepaymentAgg._sum.amount);
  const netProfit = grossProfit.minus(expenseTotal).minus(interestExpense);
  const revenueNum = revenue.toNumber();
  const grossMargin = revenueNum > 0 ? (grossProfit.toNumber() / revenueNum) * 100 : 0;
  const netMargin = revenueNum > 0 ? (netProfit.toNumber() / revenueNum) * 100 : 0;

  // Due *created* by invoices raised inside this window — a period flow.
  const periodDueCreated = sales.reduce((sum, s) => sum.plus(s.amountDue), new Prisma.Decimal(0));
  const purchasesGrandTotal = purchases.reduce((sum, p) => sum.plus(p.itemsTotal), new Prisma.Decimal(0));

  return {
    sales_count: sales.length,
    purchases_count: purchases.length,
    sales_grand_total: revenueNum,
    purchases_grand_total: purchasesGrandTotal.toNumber(),
    period_due_created: periodDueCreated.toNumber(),
    // The canonical "Total Due": every active customer's live balance, not
    // clipped to the reporting window, because a balance is not a flow.
    total_customer_due_outstanding: toNumber(customerDueAgg._sum.previousDue ?? 0),
    // The supplier-side counterpart: every active supplier's live balance —
    // what this business still owes them, not clipped to the reporting
    // window. Floored per supplier before summing: a supplier in credit
    // (negative previousDue) owes nothing and must not offset what's owed
    // to a different supplier.
    total_supplier_due_outstanding: supplierDueRows.reduce((sum, r) => sum + Math.max(0, toNumber(r.previousDue)), 0),
    due_collection: dueCollection.toNumber(),

    // Cash flow — in
    cash_from_sales: cashFromSales.toNumber(),
    investor_cash: investorCash.toNumber(),
    bank_loan_cash: bankLoanCash.toNumber(),
    investment_cash: investmentCash.toNumber(),
    total_cash_in: totalCashIn.toNumber(),

    // Cash flow — out
    cash_to_suppliers: cashToSuppliers.toNumber(),
    expense_total: expenseTotal.toNumber(),
    // The two pieces expense_total splits into for cash-flow purposes: what
    // actually left the till this period vs. what was drawn from the
    // petty-cash fund instead (already left the till earlier, as a top-up).
    cash_expense_total: cashExpenseTotal.toNumber(),
    petty_cash_topup_total: pettyCashTopUpTotal.toNumber(),
    investment_repayments_total: investmentRepaymentsTotal.toNumber(),
    refunds_total: refundsTotal.toNumber(),
    total_cash_out: totalCashOut.toNumber(),

    net_cash: netCash.toNumber(),
    // Net movement within the window (net_cash) vs. the all-time position at
    // the end of it (cash_in_hand) — two different questions.
    cash_in_hand: cashInHand.toNumber(),

    // Profit & loss
    returns_total: returnsTotal.toNumber(),
    revenue: revenueNum,
    cost_of_goods_sold: costOfGoodsSold.toNumber(),
    gross_profit: grossProfit.toNumber(),
    interest_expense: interestExpense.toNumber(),
    net_profit: netProfit.toNumber(),
    gross_margin_pct: grossMargin,
    net_margin_pct: netMargin,
  };
}

reportsRouter.get(
  "/records",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const { dateFrom, dateTo } = parseDateRange(req);
    res.json(await computeRecords(dateFrom, dateTo));
  })
);

reportsRouter.get(
  "/records/pdf",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const { dateFrom, dateTo } = parseDateRange(req);
    const title = String(req.query.title || "Record");
    const summary = await computeRecords(dateFrom, dateTo);
    const settings = await getSettingsOrDefault();

    const pdf = await buildRecordPdf({
      title,
      generatedAt: new Date(),
      summary,
      settings,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${title.replace(/[^a-z0-9]+/gi, "_")}.pdf"`);
    res.send(pdf);
  })
);

reportsRouter.get(
  "/export/csv",
  rolesRequired("ADMIN", "MANAGER"),
  wrapAsync(async (req, res) => {
    const reportType = (req.query.type as string) || "sales";
    const rows: string[] = [];
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // Currency named once, in the header of each money column — never in the
    // value cells, since a symbol prefix on a numeric cell breaks how
    // spreadsheet software parses the column as numbers.
    const settings = await getSettingsOrDefault();
    const currencyCode = (settings.currency || "BDT").toUpperCase();

    if (reportType === "sales") {
      rows.push(
        [
          "Invoice",
          "Customer",
          "Date",
          `Subtotal (${currencyCode})`,
          `Discount (${currencyCode})`,
          `VAT (${currencyCode})`,
          `Grand Total (${currencyCode})`,
          "Status",
        ].join(",")
      );
      const sales = await prisma.sale.findMany({ orderBy: { createdAt: "desc" }, include: { customer: true } });
      for (const s of sales) {
        rows.push(
          [
            esc(s.invoiceNo),
            esc(s.customer ? s.customer.name : "Walk-in"),
            esc(s.createdAt.toISOString()),
            esc(toNumber(s.subtotal)),
            esc(toNumber(s.discountTotal)),
            esc(toNumber(s.vatTotal)),
            esc(toNumber(s.grandTotal)),
            esc(s.status.toLowerCase()),
          ].join(",")
        );
      }
    } else if (reportType === "purchases") {
      rows.push(["Invoice", "Supplier", "Date", `Grand Total (${currencyCode})`, "Status"].join(","));
      const purchases = await prisma.purchase.findMany({ orderBy: { createdAt: "desc" }, include: { supplier: true } });
      for (const p of purchases) {
        rows.push(
          [
            esc(p.invoiceNo),
            esc(p.supplier ? p.supplier.name : ""),
            esc(p.createdAt.toISOString()),
            esc(toNumber(p.grandTotal)),
            esc(p.status.toLowerCase()),
          ].join(",")
        );
      }
    } else if (reportType === "inventory") {
      rows.push(["SKU", "Name", "Category", "Current Stock", "Minimum Stock", "Status"].join(","));
      const products = await prisma.product.findMany({ where: { isActive: true }, include: { category: true } });
      for (const p of products) {
        const currentStock = toNumber(p.currentStock);
        const minimumStock = toNumber(p.minimumStock);
        const status = currentStock <= 0 ? "out_of_stock" : currentStock <= minimumStock ? "low_stock" : "in_stock";
        rows.push(
          [esc(p.sku), esc(p.name), esc(p.category ? p.category.name : ""), esc(currentStock), esc(minimumStock), esc(status)].join(",")
        );
      }
    } else {
      return res.status(400).json({ error: "Unknown report type" });
    }

    const csv = rows.join("\n");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="${reportType}_report.csv"`);
    res.send(csv);
  })
);
