import { resetDb, seed, loginAgent } from "./helpers";
import { prisma } from "../prisma";

let ctx: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Seeded rows always land at `now`; reporting-window tests need them in the
 * past, and only expenses/investments carry their own explicit date column. */
async function backdateSale(id: number, iso: string) {
  await prisma.sale.update({ where: { id }, data: { createdAt: new Date(iso) } });
}
async function backdatePurchase(id: number, iso: string) {
  await prisma.purchase.update({ where: { id }, data: { createdAt: new Date(iso) } });
}

describe("cost snapshot on sale items", () => {
  it("stamps each sale line with the product's purchase price at the moment of sale", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(sale.status).toBe(201);

    const items = await prisma.saleItem.findMany({ where: { saleId: sale.body.item.id } });
    expect(items).toHaveLength(1);
    expect(Number(items[0].unitCost)).toBe(8);
    expect(Number(items[0].unitPrice)).toBe(10);
  });

  it("snapshots the new cost after a re-price, leaving earlier lines alone", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const first = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer One",
        customer_phone: "01700000001",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(first.status).toBe(201);

    await prisma.product.update({ where: { id: ctx.productId }, data: { purchasePrice: 9 } });

    const second = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer Two",
        customer_phone: "01700000002",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(second.status).toBe(201);

    const firstItems = await prisma.saleItem.findMany({ where: { saleId: first.body.item.id } });
    const secondItems = await prisma.saleItem.findMany({ where: { saleId: second.body.item.id } });
    expect(Number(firstItems[0].unitCost)).toBe(8);
    expect(Number(secondItems[0].unitCost)).toBe(9);

    // COGS is 5 * 8 + 5 * 9 = 85 against revenue of 100.
    const records = await agent.get("/api/v1/reports/records");
    expect(records.status).toBe(200);
    expect(records.body.revenue).toBe(100);
    expect(records.body.cost_of_goods_sold).toBe(85);
    expect(records.body.gross_profit).toBe(15);
  });

  it("keeps historical profit fixed when the product's purchase price changes later", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(sale.status).toBe(201);

    // Sold 5 @ 10 with a cost of 8: revenue 50, COGS 40, profit 10.
    const profitBefore = await agent.get("/api/v1/reports/profit");
    expect(profitBefore.status).toBe(200);
    expect(profitBefore.body.totals.total_profit).toBe(10);

    // Re-pricing the product must not rewrite profit already booked. Under the
    // old behaviour COGS would have jumped to 5 * 50 = 250 and profit to -200.
    await prisma.product.update({ where: { id: ctx.productId }, data: { purchasePrice: 50 } });

    const profitAfter = await agent.get("/api/v1/reports/profit");
    expect(profitAfter.status).toBe(200);
    expect(profitAfter.body.items).toHaveLength(1);
    expect(profitAfter.body.items[0].product_id).toBe(ctx.productId);
    expect(profitAfter.body.items[0].quantity_sold).toBe(5);
    expect(profitAfter.body.items[0].revenue).toBe(50);
    expect(profitAfter.body.items[0].cost).toBe(40);
    expect(profitAfter.body.items[0].profit).toBe(10);
    expect(profitAfter.body.totals.total_profit).toBe(10);

    const records = await agent.get("/api/v1/reports/records");
    expect(records.status).toBe(200);
    expect(records.body.revenue).toBe(50);
    expect(records.body.cost_of_goods_sold).toBe(40);
    expect(records.body.gross_profit).toBe(10);
    expect(records.body.net_profit).toBe(10);
  });
});

describe("cash in hand", () => {
  it("is scoped to the selected period and to cash-method transactions only", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    // --- January: entirely outside the window we'll query. If cash_in_hand
    // were still an all-time balance, this would leak into the March figure —
    // it must not, now that it's a till reading for the period shown. ---
    const janSale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer One",
        customer_phone: "01700000001",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 30,
      });
    expect(janSale.status).toBe(201);
    await backdateSale(janSale.body.item.id, "2026-01-10T10:00:00.000Z");

    // --- March: a cash sale, a card sale, a cash purchase, a cash expense.
    // The card sale must count toward net_cash/cash_from_sales but NOT
    // toward cash_in_hand — a card payment never touches the physical till. ---
    const marCashSale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer Two",
        customer_phone: "01700000002",
        payment_method: "cash",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(marCashSale.status).toBe(201);
    await backdateSale(marCashSale.body.item.id, "2026-03-10T10:00:00.000Z");

    const marCardSale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer Three",
        customer_phone: "01700000003",
        payment_method: "card",
        items: [{ product_id: ctx.productId, quantity: 4, unit_price: 10 }],
        amount_paid: 40,
      });
    expect(marCardSale.status).toBe(201);
    await backdateSale(marCardSale.body.item.id, "2026-03-11T10:00:00.000Z");

    const marPurchase = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        payment_method: "cash",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 8 }],
        amount_paid: 25,
      });
    expect(marPurchase.status).toBe(201);
    await backdatePurchase(marPurchase.body.item.id, "2026-03-10T10:00:00.000Z");

    const marExpense = await agent
      .post("/api/v1/expenses")
      .set("X-CSRF-Token", csrfToken)
      .send({ period_type: "daily", category: "Fuel", amount: 5, payment_method: "cash", expense_date: "2026-03-10" });
    expect(marExpense.status).toBe(201);

    const res = await agent.get("/api/v1/reports/records?date_from=2026-03-01&date_to=2026-03-31");
    expect(res.status).toBe(200);

    // Period flows see March only, both sales included regardless of method.
    expect(res.body.sales_count).toBe(2);
    expect(res.body.cash_from_sales).toBe(90);
    expect(res.body.net_cash).toBe(60); // 90 - 25 - 5, all methods

    // Cash in hand: only the cash sale in, only the cash purchase/expense out.
    // January's activity does not leak in; the card sale does not count.
    // 50 - 25 - 5 = 20.
    expect(res.body.cash_in_hand).toBe(20);
  });

  it("excludes investment inflows and repayments entirely — they never touch the till", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer One",
        customer_phone: "01700000001",
        payment_method: "cash",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(sale.status).toBe(201);
    await backdateSale(sale.body.item.id, "2026-03-10T10:00:00.000Z");

    const investment = await agent
      .post("/api/v1/investments")
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "investor", source_name: "Founder", amount: 1000, investment_date: "2026-03-10" });
    expect(investment.status).toBe(201);

    const repayment = await agent
      .post(`/api/v1/investments/${investment.body.item.id}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 400, repayment_date: "2026-03-10" });
    expect(repayment.status).toBe(201);

    const res = await agent.get("/api/v1/reports/records?date_from=2026-03-01&date_to=2026-03-31");
    expect(res.status).toBe(200);
    // net_cash and investment_repayments_total do reflect the loan activity...
    expect(res.body.investment_cash).toBe(1000);
    expect(res.body.investment_repayments_total).toBe(400);
    expect(res.body.net_cash).toBe(650); // 50 + 1000 - 400
    // ...but cash_in_hand is the sale alone: no investment field has a
    // payment method, so none of it can be counted as a till event.
    expect(res.body.cash_in_hand).toBe(50);
  });

  it("exposes the same cash position on the dashboard summary", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 50,
      });
    expect(sale.status).toBe(201);

    const expense = await agent
      .post("/api/v1/expenses")
      .set("X-CSRF-Token", csrfToken)
      .send({ period_type: "daily", category: "Fuel", amount: 20 });
    expect(expense.status).toBe(201);

    const summary = await agent.get("/api/v1/dashboard/summary");
    expect(summary.status).toBe(200);
    expect(summary.body.cash_in_hand).toBe(30);
  });
});

describe("report totals naming", () => {
  it("reports the customers' live outstanding due on the sales report", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 30,
      });
    expect(sale.status).toBe(201);

    const res = await agent.get("/api/v1/reports/sales");
    expect(res.status).toBe(200);
    expect(res.body.totals.customers_live_outstanding_due).toBe(20);
    expect(res.body.totals.grand_total).toBe(50);
    expect(res.body.totals.due_total).toBeUndefined();
  });

  it("reports the suppliers' live outstanding due on the purchases report", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const purchase = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 10, unit_price: 8 }],
        amount_paid: 50,
      });
    expect(purchase.status).toBe(201);

    const res = await agent.get("/api/v1/reports/purchases");
    expect(res.status).toBe(200);
    expect(res.body.totals.suppliers_live_outstanding_due).toBe(30);
    expect(res.body.totals.grand_total).toBe(80);
    expect(res.body.totals.due_total).toBeUndefined();
  });

  it("scopes period_due_created to the window while the total customer due stays all-time", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    // January: 20 of due created, still owed today.
    const janSale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer One",
        customer_phone: "01700000001",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 30,
      });
    expect(janSale.status).toBe(201);
    expect(janSale.body.item.amount_due).toBe(20);
    await backdateSale(janSale.body.item.id, "2026-01-10T10:00:00.000Z");

    // March: a different customer, 5 of due created.
    const marSale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Buyer Two",
        customer_phone: "01700000002",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 45,
      });
    expect(marSale.status).toBe(201);
    expect(marSale.body.item.amount_due).toBe(5);
    await backdateSale(marSale.body.item.id, "2026-03-10T10:00:00.000Z");

    const res = await agent.get("/api/v1/reports/records?date_from=2026-03-01&date_to=2026-03-31");
    expect(res.status).toBe(200);
    // A flow: only the due raised by March invoices.
    expect(res.body.period_due_created).toBe(5);
    // A balance: every active customer's live due, January's included.
    expect(res.body.total_customer_due_outstanding).toBe(25);
    expect(res.body.outstanding_due).toBeUndefined();
  });
});
