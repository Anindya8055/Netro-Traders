import { app, resetDb, seed, loginAgent } from "./helpers";
import { prisma } from "../prisma";

let ctx: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createSale(agent: Awaited<ReturnType<typeof loginAgent>>["agent"], csrfToken: string, quantity = 10) {
  const res = await agent
    .post("/api/v1/sales")
    .set("X-CSRF-Token", csrfToken)
    .send({
      customer_name: "Return Buyer",
      customer_phone: "01700000099",
      items: [{ product_id: ctx.productId, quantity, unit_price: 10 }],
      amount_paid: quantity * 10,
    });
  expect(res.status).toBe(201);
  return res.body.item;
}

describe("sale returns", () => {
  it("records a partial return, restocks the product, and leaves the sale completed", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 10);
    const saleItemId = sale.items[0].id;

    const res = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 3 }], refund_amount: 30 });

    expect(res.status).toBe(201);
    expect(res.body.item.goods_value).toBe(30);
    expect(res.body.item.refund_amount).toBe(30);
    expect(res.body.item.credit_amount).toBe(0);

    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(93); // 100 - 10 sold + 3 returned

    const updatedSale = await agent.get(`/api/v1/sales/${sale.id}`).set("X-CSRF-Token", csrfToken);
    expect(updatedSale.body.item.status).toBe("completed");
  });

  it("flips the sale to returned once the remaining quantity is returned", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 5);
    const saleItemId = sale.items[0].id;

    const res = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 5 }], refund_amount: 50 });
    expect(res.status).toBe(201);

    const updatedSale = await agent.get(`/api/v1/sales/${sale.id}`).set("X-CSRF-Token", csrfToken);
    expect(updatedSale.body.item.status).toBe("returned");
  });

  it("nets revenue and COGS to zero for a fully returned sale, not to a negative", async () => {
    // A fully-returned sale drops out of the COMPLETED filter that most of the
    // system uses, so its own revenue/COGS query must keep counting it and let
    // the return subtract against it — otherwise the return has nothing left
    // to net against and double-subtracts the goods value.
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 5); // 5 * 10 = 50
    const saleItemId = sale.items[0].id;

    const ret = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 5 }], refund_amount: 50 });
    expect(ret.status).toBe(201);

    const updatedSale = await agent.get(`/api/v1/sales/${sale.id}`).set("X-CSRF-Token", csrfToken);
    expect(updatedSale.body.item.status).toBe("returned");

    const records = await agent.get("/api/v1/reports/records");
    expect(records.status).toBe(200);
    expect(records.body.revenue).toBe(0);
    expect(records.body.cost_of_goods_sold).toBe(0);
    expect(records.body.returns_total).toBe(50);
    // The original payment genuinely arrived and the refund is tracked as its
    // own outflow — cash_from_sales must not be zeroed out by the return too.
    expect(records.body.cash_from_sales).toBe(50);
    expect(records.body.refunds_total).toBe(50);
  });

  it("rejects returning more than sold minus already returned", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 5);
    const saleItemId = sale.items[0].id;

    const first = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 3 }], refund_amount: 30 });
    expect(first.status).toBe(201);

    const second = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 3 }], refund_amount: 30 });
    expect(second.status).toBe(400);
  });

  it("refund_amount + credit_amount always equals goods_value, when the customer has due to credit against", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    // Paid 60 of a 100 invoice, so the customer carries a 40 due balance —
    // enough headroom for this return's 25 credit portion.
    const create = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Return Buyer",
        customer_phone: "01700000099",
        items: [{ product_id: ctx.productId, quantity: 10, unit_price: 10 }],
        amount_paid: 60,
      });
    expect(create.status).toBe(201);
    const sale = create.body.item;
    const saleItemId = sale.items[0].id;

    const res = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 4 }], refund_amount: 15 });

    expect(res.status).toBe(201);
    expect(res.body.item.goods_value).toBe(40);
    expect(res.body.item.refund_amount).toBe(15);
    expect(res.body.item.credit_amount).toBe(25);
    expect(res.body.item.refund_amount + res.body.item.credit_amount).toBe(res.body.item.goods_value);

    const customer = await prisma.customer.findFirst({ where: { mobile: "01700000099" } });
    expect(Number(customer!.previousDue)).toBe(15); // 40 due - 25 credited
  });

  it("rejects a credit that would exceed the customer's outstanding due", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    // Paid in full — no due to credit against, so any non-cash portion of a
    // return must be rejected rather than manufacturing a negative balance.
    const sale = await createSale(agent, csrfToken, 10);
    const saleItemId = sale.items[0].id;

    const res = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 4 }], refund_amount: 15 });

    expect(res.status).toBe(400);

    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(90); // unchanged — rejected before any stock/due mutation
  });

  it("caps credit at the customer's outstanding due", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    // Fully paid sale -> customer due is 0, so any credit portion is rejected.
    const sale = await createSale(agent, csrfToken, 10);
    const saleItemId = sale.items[0].id;

    const res = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 4 }], refund_amount: 10 });

    expect(res.status).toBe(400);
  });

  it("reverses COGS using the original unitCost, not a since-changed purchase price", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 5); // unitCost snapshotted at 8
    const saleItemId = sale.items[0].id;

    await prisma.product.update({ where: { id: ctx.productId }, data: { purchasePrice: 50 } });

    const ret = await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 2 }], refund_amount: 20 });
    expect(ret.status).toBe(201);

    const records = await agent.get("/api/v1/reports/records").set("X-CSRF-Token", csrfToken);
    // sold 5 @ cost 8 = 40 COGS, returned 2 @ cost 8 = 16 reversed -> 24, not
    // using the now-current purchase price of 50.
    expect(records.body.cost_of_goods_sold).toBe(24);
    expect(records.body.returns_total).toBe(20);
    expect(records.body.refunds_total).toBe(20);
  });

  it("drops cash_in_hand by the refund amount", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 10);
    const saleItemId = sale.items[0].id;

    const before = await agent.get("/api/v1/reports/records").set("X-CSRF-Token", csrfToken);
    const cashBefore = before.body.cash_in_hand;

    await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 3 }], refund_amount: 30 });

    const after = await agent.get("/api/v1/reports/records").set("X-CSRF-Token", csrfToken);
    expect(after.body.cash_in_hand).toBe(cashBefore - 30);
  });

  it("is admin-only", async () => {
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginAgent("admin@test.com");
    const sale = await createSale(adminAgent, adminCsrf, 5);
    const saleItemId = sale.items[0].id;

    const { agent: managerAgent, csrfToken: managerCsrf } = await loginAgent("manager@test.com");
    const res = await managerAgent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", managerCsrf)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 1 }], refund_amount: 10 });
    expect(res.status).toBe(403);
  });

  it("rejects cancelling a sale that already has a recorded return", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const sale = await createSale(agent, csrfToken, 5);
    const saleItemId = sale.items[0].id;

    await agent
      .post(`/api/v1/sales/${sale.id}/returns`)
      .set("X-CSRF-Token", csrfToken)
      .send({ items: [{ sale_item_id: saleItemId, quantity: 1 }], refund_amount: 10 });

    const cancel = await agent.post(`/api/v1/sales/${sale.id}/cancel`).set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(400);
  });
});
