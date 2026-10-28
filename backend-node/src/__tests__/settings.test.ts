import { app, resetDb, seed, loginAgent } from "./helpers";
import { prisma } from "../prisma";

beforeEach(async () => {
  await resetDb();
  await seed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("settings currency", () => {
  it("accepts a valid 3-letter code and normalizes to uppercase", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent.put("/api/v1/settings").set("X-CSRF-Token", csrfToken).send({ currency: "usd" });
    expect(res.status).toBe(200);
    expect(res.body.item.currency).toBe("USD");

    const settings = await prisma.settings.findUnique({ where: { id: 1 } });
    expect(settings!.currency).toBe("USD");
  });

  it("rejects a code that isn't a plausible ISO-4217 shape", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");

    for (const bad of ["", "US", "DOLLAR", "12A", "  "]) {
      const res = await agent.put("/api/v1/settings").set("X-CSRF-Token", csrfToken).send({ currency: bad });
      expect(res.status).toBe(400);
    }

    // Confirms the bad values never reached the DB (the column is VarChar(10),
    // so an unvalidated long string would previously 500 rather than 400).
    const settings = await prisma.settings.findUnique({ where: { id: 1 } });
    expect(settings!.currency).toBe("BDT");
  });

  it("only an admin can change settings", async () => {
    const { agent, csrfToken } = await loginAgent("manager@test.com");
    const res = await agent.put("/api/v1/settings").set("X-CSRF-Token", csrfToken).send({ currency: "EUR" });
    expect(res.status).toBe(403);
  });
});
