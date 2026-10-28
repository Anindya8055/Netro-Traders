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

describe("purchases", () => {
  it("rejects a zero unit price", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 0 }],
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/greater than zero/i);
  });

  it("increments stock and carries supplier due forward", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const purchase1 = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 10, unit_price: 8 }],
        amount_paid: 50,
      });
    expect(purchase1.status).toBe(201);
    expect(purchase1.body.item.grand_total).toBe(80);
    expect(purchase1.body.item.amount_due).toBe(30);

    const purchase2 = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 8 }],
      });
    expect(purchase2.status).toBe(201);
    expect(purchase2.body.item.previous_due).toBe(30);
    expect(purchase2.body.item.grand_total).toBe(70);

    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(115);
  });

  it("only admins can create a purchase", async () => {
    const { agent, csrfToken } = await loginAgent("manager@test.com");
    const res = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({ supplier_id: ctx.supplierId, items: [{ product_id: ctx.productId, quantity: 1, unit_price: 8 }] });
    expect(res.status).toBe(403);
  });
});

describe("purchase cancellation", () => {
  it("cancels a purchase, pulls the goods back out of stock, and rewinds the supplier's due", async () => {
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
    expect(purchase.body.item.previous_due).toBe(0);
    expect(purchase.body.item.amount_due).toBe(30);

    const stocked = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(stocked!.currentStock)).toBe(110);

    const cancel = await agent
      .post(`/api/v1/purchases/${purchase.body.item.id}/cancel`)
      .set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(200);
    expect(cancel.body.item.id).toBe(purchase.body.item.id);
    expect(cancel.body.item.status).toBe("cancelled");

    // Stock returns to the pre-purchase level, and the supplier's live balance
    // rewinds to the balance the cancelled invoice had carried forward.
    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(100);

    const supplier = await prisma.supplier.findUnique({ where: { id: ctx.supplierId } });
    expect(Number(supplier!.previousDue)).toBe(0);
  });

  it("writes a reversing inventory log for every cancelled purchase line", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const purchase = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 10, unit_price: 8 }],
        amount_paid: 80,
      });
    await agent.post(`/api/v1/purchases/${purchase.body.item.id}/cancel`).set("X-CSRF-Token", csrfToken);

    const logs = await prisma.inventoryLog.findMany({
      where: { referenceType: "purchase", referenceId: purchase.body.item.id },
      orderBy: { id: "asc" },
    });
    expect(logs).toHaveLength(2);
    expect(logs[0].movementType).toBe("PURCHASE");
    expect(Number(logs[0].quantityChange)).toBe(10);
    expect(Number(logs[0].stockAfter)).toBe(110);
    expect(logs[1].movementType).toBe("ADJUSTMENT");
    expect(Number(logs[1].quantityChange)).toBe(-10);
    expect(Number(logs[1].stockAfter)).toBe(100);
    expect(logs[1].note).toBe("Purchase cancelled");
  });

  it("refuses to cancel the same purchase twice", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const purchase = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 4, unit_price: 8 }],
        amount_paid: 32,
      });

    const first = await agent
      .post(`/api/v1/purchases/${purchase.body.item.id}/cancel`)
      .set("X-CSRF-Token", csrfToken);
    expect(first.status).toBe(200);

    const second = await agent
      .post(`/api/v1/purchases/${purchase.body.item.id}/cancel`)
      .set("X-CSRF-Token", csrfToken);
    expect(second.status).toBe(400);
    expect(second.body.error).toMatch(/only completed purchases/i);

    // The second attempt must not double-reverse the stock.
    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(100);
  });

  it("blocks cancelling a purchase when a newer completed invoice exists for the same supplier", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const purchase1 = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 10, unit_price: 8 }],
        amount_paid: 50,
      });
    const purchase2 = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 5, unit_price: 8 }],
        amount_paid: 0,
      });
    expect(purchase2.status).toBe(201);
    // The newer invoice carried the older one's 30 due forward, which is
    // exactly why the older one can no longer be rewound.
    expect(purchase2.body.item.previous_due).toBe(30);

    const cancel = await agent
      .post(`/api/v1/purchases/${purchase1.body.item.id}/cancel`)
      .set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(400);
    expect(cancel.body.error).toMatch(/newer invoice/i);

    const supplier = await prisma.supplier.findUnique({ where: { id: ctx.supplierId } });
    expect(Number(supplier!.previousDue)).toBe(70);
  });

  it("blocks cancelling a purchase whose goods have already been sold", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    const purchase = await agent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", csrfToken)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 10, unit_price: 8 }],
        amount_paid: 80,
      });
    expect(purchase.status).toBe(201);

    // Stock is 110; selling 105 leaves 5, so reversing the 10 purchased units
    // would drive stock to -5.
    const sale = await agent
      .post("/api/v1/sales")
      .set("X-CSRF-Token", csrfToken)
      .send({
        customer_name: "Test Buyer",
        customer_phone: "01700000000",
        items: [{ product_id: ctx.productId, quantity: 105, unit_price: 10 }],
        amount_paid: 1050,
      });
    expect(sale.status).toBe(201);

    const cancel = await agent
      .post(`/api/v1/purchases/${purchase.body.item.id}/cancel`)
      .set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(400);
    expect(cancel.body.error).toMatch(/already been sold/i);

    // Nothing partially applied: stock and status are untouched.
    const product = await prisma.product.findUnique({ where: { id: ctx.productId } });
    expect(Number(product!.currentStock)).toBe(5);
    const stored = await prisma.purchase.findUnique({ where: { id: purchase.body.item.id } });
    expect(stored!.status).toBe("COMPLETED");
  });

  it("only admins can cancel a purchase", async () => {
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginAgent("admin@test.com");
    const purchase = await adminAgent
      .post("/api/v1/purchases")
      .set("X-CSRF-Token", adminCsrf)
      .send({
        supplier_id: ctx.supplierId,
        items: [{ product_id: ctx.productId, quantity: 1, unit_price: 8 }],
        amount_paid: 8,
      });

    const { agent: managerAgent, csrfToken: managerCsrf } = await loginAgent("manager@test.com");
    const cancel = await managerAgent
      .post(`/api/v1/purchases/${purchase.body.item.id}/cancel`)
      .set("X-CSRF-Token", managerCsrf);
    expect(cancel.status).toBe(403);

    const stored = await prisma.purchase.findUnique({ where: { id: purchase.body.item.id } });
    expect(stored!.status).toBe("COMPLETED");
  });

  it("returns 404 when cancelling a purchase that does not exist", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const cancel = await agent.post("/api/v1/purchases/999999/cancel").set("X-CSRF-Token", csrfToken);
    expect(cancel.status).toBe(404);
  });
});
