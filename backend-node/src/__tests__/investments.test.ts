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

type Agent = Awaited<ReturnType<typeof loginAgent>>["agent"];

/** Creates a bank loan through the API and returns its id. */
async function createLoan(
  agent: Agent,
  csrfToken: string,
  overrides: Record<string, unknown> = {}
): Promise<number> {
  const res = await agent
    .post("/api/v1/investments")
    .set("X-CSRF-Token", csrfToken)
    .send({
      type: "bank_loan",
      source_name: "City Bank",
      amount: 10000,
      interest_rate: 12,
      investment_date: "2026-01-01",
      ...overrides,
    });
  expect(res.status).toBe(201);
  return res.body.item.id as number;
}

describe("investment repayments", () => {
  it("records a principal repayment against the investment", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const res = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 2500, repayment_date: "2026-04-01", notes: "Q1 instalment" });

    expect(res.status).toBe(201);
    expect(res.body.item.investment_id).toBe(loanId);
    expect(res.body.item.type).toBe("principal");
    expect(res.body.item.amount).toBe(2500);
    expect(res.body.item.repayment_date).toBe("2026-04-01");
    expect(res.body.item.notes).toBe("Q1 instalment");
    expect(res.body.item.created_by).toBe("Admin User");

    const stored = await prisma.investmentRepayment.findMany({ where: { investmentId: loanId } });
    expect(stored).toHaveLength(1);
    expect(stored[0].type).toBe("PRINCIPAL");
    expect(Number(stored[0].amount)).toBe(2500);
    expect(stored[0].createdById).toBe(ctx.adminId);
  });

  it("accepts the repayment type in any casing and defaults the date to today", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const res = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "INTEREST", amount: 300 });

    expect(res.status).toBe(201);
    expect(res.body.item.type).toBe("interest");
    expect(res.body.item.repayment_date).toBe(new Date().toISOString().slice(0, 10));
    expect(res.body.item.notes).toBeNull();
  });

  it("rejects an unknown repayment type", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const res = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "capital", amount: 100 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid repayment type/i);
  });

  it("rejects a non-positive repayment amount", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const zero = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 0 });
    expect(zero.status).toBe(400);
    expect(zero.body.error).toMatch(/greater than zero/i);

    const negative = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: -50 });
    expect(negative.status).toBe(400);
  });

  it("rejects an unparseable repayment date", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const res = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 100, repayment_date: "01-01-2026" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid repayment date/i);
  });

  it("refuses a principal repayment larger than the remaining balance", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const first = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 9000, repayment_date: "2026-02-01" });
    expect(first.status).toBe(201);

    // 1000 of principal is left, so 1500 must be refused.
    const second = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 1500, repayment_date: "2026-03-01" });
    expect(second.status).toBe(400);
    expect(second.body.error).toMatch(/exceeds the remaining balance of 1000\.00/i);

    // Interest is not capped by the principal balance.
    const interest = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "interest", amount: 1500, repayment_date: "2026-03-01" });
    expect(interest.status).toBe(201);
  });

  it("returns 404 when repaying an investment that does not exist", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent
      .post("/api/v1/investments/999999/repayments")
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 100 });
    expect(res.status).toBe(404);
  });

  it("only admins can record a repayment", async () => {
    const { agent: adminAgent, csrfToken: adminCsrf } = await loginAgent("admin@test.com");
    const loanId = await createLoan(adminAgent, adminCsrf);

    const { agent, csrfToken } = await loginAgent("manager@test.com");
    const res = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 100 });
    expect(res.status).toBe(403);

    expect(await prisma.investmentRepayment.count()).toBe(0);
  });

  it("lists repayments newest first with principal and interest totalled separately", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    for (const body of [
      { type: "principal", amount: 2000, repayment_date: "2026-02-01" },
      { type: "interest", amount: 300, repayment_date: "2026-03-01" },
      { type: "principal", amount: 1000, repayment_date: "2026-04-01" },
    ]) {
      const created = await agent
        .post(`/api/v1/investments/${loanId}/repayments`)
        .set("X-CSRF-Token", csrfToken)
        .send(body);
      expect(created.status).toBe(201);
    }

    const res = await agent.get(`/api/v1/investments/${loanId}/repayments`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(3);
    expect(res.body.items.map((i: { repayment_date: string }) => i.repayment_date)).toEqual([
      "2026-04-01",
      "2026-03-01",
      "2026-02-01",
    ]);
    expect(res.body.totals.total_repaid_principal).toBe(3000);
    expect(res.body.totals.outstanding_principal).toBe(7000);
    expect(res.body.totals.total_repaid_interest).toBe(300);
  });

  it("returns 404 when listing repayments for an investment that does not exist", async () => {
    const { agent } = await loginAgent("admin@test.com");
    const res = await agent.get("/api/v1/investments/999999/repayments");
    expect(res.status).toBe(404);
  });

  it("carries the repaid and outstanding principal on every investment listing row", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);
    const investorId = await createLoan(agent, csrfToken, {
      type: "investor",
      source_name: "Silent Partner",
      amount: 5000,
      interest_rate: null,
    });

    await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 4000, repayment_date: "2026-02-01" });
    // Interest never retires principal, so it must not move these figures.
    await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "interest", amount: 900, repayment_date: "2026-02-01" });

    const res = await agent.get("/api/v1/investments");
    expect(res.status).toBe(200);

    const rows: Record<number, { total_repaid_principal: number; outstanding_principal: number }> = {};
    for (const row of res.body.items as { id: number; total_repaid_principal: number; outstanding_principal: number }[]) {
      rows[row.id] = row;
    }
    expect(rows[loanId].total_repaid_principal).toBe(4000);
    expect(rows[loanId].outstanding_principal).toBe(6000);
    // An investment with no repayments still reports the full amount outstanding.
    expect(rows[investorId].total_repaid_principal).toBe(0);
    expect(rows[investorId].outstanding_principal).toBe(5000);
  });

  it("refuses to lower an investment's amount below the principal already repaid", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 6000, repayment_date: "2026-02-01" });

    const tooLow = await agent
      .put(`/api/v1/investments/${loanId}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ amount: 5000 });
    expect(tooLow.status).toBe(400);
    expect(tooLow.body.error).toMatch(/6000\.00 of principal already repaid/i);

    // Still above the repaid principal, so this one is allowed.
    const allowed = await agent
      .put(`/api/v1/investments/${loanId}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ amount: 7000 });
    expect(allowed.status).toBe(200);
    expect(allowed.body.item.amount).toBe(7000);

    const stored = await prisma.investment.findUnique({ where: { id: loanId } });
    expect(Number(stored!.amount)).toBe(7000);
  });
});

describe("loan interest accrual", () => {
  // Simple interest on the outstanding principal, the same formula the report uses.
  const simple = (principal: number, rate: number, days: number) => (principal * rate * days) / (100 * 365);

  async function interestExpense(agent: Agent): Promise<number> {
    const res = await agent.get("/api/v1/reports/records?date_from=2026-01-01&date_to=2026-07-01");
    expect(res.status).toBe(200);
    return res.body.interest_expense as number;
  }

  it("accrues interest on the full principal while none of it has been repaid", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    await createLoan(agent, csrfToken);

    // 2026-01-01 through the end of 2026-07-01 is 182 days.
    expect(await interestExpense(agent)).toBeCloseTo(simple(10000, 12, 182), 2);
  });

  it("drops the interest expense once part of the principal is repaid", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const before = await interestExpense(agent);
    expect(before).toBeCloseTo(simple(10000, 12, 182), 2);

    // 2026-01-01 to 2026-04-01 is 90 days; the remaining 92 days run on 4000.
    const repaid = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 6000, repayment_date: "2026-04-01" });
    expect(repaid.status).toBe(201);

    const after = await interestExpense(agent);
    expect(after).toBeCloseTo(simple(10000, 12, 90) + simple(4000, 12, 92), 2);
    expect(after).toBeLessThan(before);
  });

  it("leaves the principal and the interest expense untouched when interest itself is repaid", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const before = await interestExpense(agent);

    const repaid = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "interest", amount: 5000, repayment_date: "2026-04-01" });
    expect(repaid.status).toBe(201);

    // Interest expense is an accrual, not a cash figure: paying it settles the
    // liability but neither shrinks the principal nor rewrites the accrual.
    expect(await interestExpense(agent)).toBeCloseTo(before, 2);

    const totals = await agent.get(`/api/v1/investments/${loanId}/repayments`);
    expect(totals.body.totals.total_repaid_principal).toBe(0);
    expect(totals.body.totals.outstanding_principal).toBe(10000);
    expect(totals.body.totals.total_repaid_interest).toBe(5000);
  });

  it("stops accruing interest entirely once the principal reaches zero", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const loanId = await createLoan(agent, csrfToken);

    const repaid = await agent
      .post(`/api/v1/investments/${loanId}/repayments`)
      .set("X-CSRF-Token", csrfToken)
      .send({ type: "principal", amount: 10000, repayment_date: "2026-04-01" });
    expect(repaid.status).toBe(201);

    // Only the first 90 days accrue; after that the balance is zero.
    expect(await interestExpense(agent)).toBeCloseTo(simple(10000, 12, 90), 2);
  });
});
