import request from "supertest";
import { app, resetDb, seed, loginAgent } from "./helpers";
import { prisma } from "../prisma";

beforeEach(async () => {
  await resetDb();
  await seed();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("auth", () => {
  it("rejects invalid credentials", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "admin@test.com", password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("logs in and returns /me", async () => {
    const { agent } = await loginAgent("admin@test.com");
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("admin@test.com");
    expect(me.body.user.role).toBe("admin");
  });

  it("rejects state-changing requests without a CSRF token", async () => {
    const { agent } = await loginAgent("admin@test.com");
    const res = await agent.put("/api/v1/auth/profile").send({ full_name: "New Name" });
    expect(res.status).toBe(400);
  });

  it("accepts state-changing requests with a valid CSRF token", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const res = await agent.put("/api/v1/auth/profile").set("X-CSRF-Token", csrfToken).send({ full_name: "New Name" });
    expect(res.status).toBe(200);
    expect(res.body.user.full_name).toBe("New Name");
  });

  it("401s after logout", async () => {
    const { agent, csrfToken } = await loginAgent("admin@test.com");
    const logout = await agent.post("/api/v1/auth/logout").set("X-CSRF-Token", csrfToken);
    expect(logout.status).toBe(200);
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(401);
  });
});
