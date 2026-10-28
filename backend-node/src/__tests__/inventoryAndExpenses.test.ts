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

describe("inventory adjustments", () => {
  it("applies a positive correction", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/inventory/adjustments")
      .set("X-CSRF-Token", csrfToken)
      .send({ product_id: ctx.productId, quantity_change: 10, reason: "correction" });
    expect(res.status).toBe(201);
    expect(res.body.product.current_stock).toBe(110);
  });

  it("rejects an adjustment that would push stock negative", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/inventory/adjustments")
      .set("X-CSRF-Token", csrfToken)
      .send({ product_id: ctx.productId, quantity_change: -1000, reason: "damage" });
    expect(res.status).toBe(400);
  });

  it("only admins can adjust stock", async () => {
    const { agent, csrfToken } = await loginAgent("manager@test.com");
    const res = await agent
      .post("/api/v1/inventory/adjustments")
      .set("X-CSRF-Token", csrfToken)
      .send({ product_id: ctx.productId, quantity_change: 5, reason: "correction" });
    expect(res.status).toBe(403);
  });
});

describe("expenses", () => {
  it("accepts a category valid for its period", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/expenses")
      .set("X-CSRF-Token", csrfToken)
      .send({ period_type: "daily", category: "Fuel", amount: 500 });
    expect(res.status).toBe(201);
  });

  it("rejects a category that belongs to a different period", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/expenses")
      .set("X-CSRF-Token", csrfToken)
      .send({ period_type: "daily", category: "Employee Salary", amount: 500 });
    expect(res.status).toBe(400);
  });

  it("rejects a non-positive amount", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/expenses")
      .set("X-CSRF-Token", csrfToken)
      .send({ period_type: "daily", category: "Fuel", amount: 0 });
    expect(res.status).toBe(400);
  });
});
