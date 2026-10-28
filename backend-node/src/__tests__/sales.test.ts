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

describe("sales", () => {
  it("carries due forward across invoices for the same customer", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale1 = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 30,
      });
    expect(sale1.status).toBe(201);
    expect(sale1.body.item.grand_total).toBe(50);
    expect(sale1.body.item.amount_due).toBe(20);

    const sale2 = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
      });
    expect(sale2.status).toBe(201);
    expect(sale2.body.item.previous_due).toBe(20);
    expect(sale2.body.item.grand_total).toBe(70);
    // amount_paid defaults to grand_total when omitted, so amount_due is 0.
    expect(sale2.body.item.amount_paid).toBe(70);
    expect(sale2.body.item.amount_due).toBe(0);

    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(90);
  });

  it("rejects a sale with insufficient stock", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 9999, unit_price: 10 }],
      });
    expect(res.status).toBe(400);
  });

  it("cancels a sale, restores stock, and rewinds the customer's due", async () => {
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

    const cancel = await agent.post(`/api/v1/sales/${sale.body.item.id}/cancel`).set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(200);

    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(100);

    const customer = await prisma.customer.findFirst({ where: { mobile: "01700000000" } });
    expect(Number(customer!.previousDue)).toBe(0);
  });

  it("blocks cancelling an invoice when a newer completed sale exists for the same customer", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const sale1 = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
        amount_paid: 30,
      });
    await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 10 }],
      });

    const cancel = await agent.post(`/api/v1/sales/${sale1.body.item.id}/cancel`).set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(400);
  });

  it("only admins can cancel a sale", async () => {
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginAgent("admin@test.com");
    const sale = await adminAgent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", adminCsrf)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 1, unit_price: 10 }],
        amount_paid: 10,
      });

    const { agent: managerAgent, csrfToken: managerCsrf } = await loginAgent("manager@test.com");
    const cancel = await managerAgent
      .post(`/api/v1/sales/${sale.body.item.id}/cancel`)
      .set("X-CSRF-Token", managerCsrf);
    expect(cancel.status).toBe(403);
  });
});
