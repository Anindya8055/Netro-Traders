import bcrypt from "bcryptjs";
import request from "supertest";
import { createApp } from "../app";
import { prisma } from "../prisma";

export const app = createApp();

export async function resetDb() {
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
  const tables = [
    "activity_logs",
    "inventory_logs",
    "stock_adjustments",
    "sale_return_items",
    "sale_returns",
    "sale_items",
    "sales",
    "purchase_items",
    "purchases",
    "expenses",
    "investment_repayments",
    "investments",
    "products",
    "suppliers",
    "customers",
    "categories",
    "units",
    "users",
    "settings",
  ];
  for (const t of tables) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
  }
  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
}

export async function seed() {
  const passwordHash = await bcrypt.hash("password123", 10);
  const admin = await prisma.user.create({
    data: { fullName: "Admin User", email: "admin@test.com", role: "ADMIN", passwordHash },
  });
  const manager = await prisma.user.create({
    data: { fullName: "Manager User", email: "manager@test.com", role: "MANAGER", passwordHash },
  });
  const category = await prisma.category.create({ data: { name: "Cement", isDefault: true } });
  const unit = await prisma.unit.create({ data: { name: "Bag", abbreviation: "bag" } });
  const product = await prisma.product.create({
    data: {
      sku: "CEM-00001",
      name: "Portland Cement 50kg",
      categoryId: category.id,
      unitId: unit.id,
      purchasePrice: 8,
      sellingPrice: 10,
      currentStock: 100,
      minimumStock: 10,
    },
  });
  const supplier = await prisma.supplier.create({ data: { name: "ACME Supplies", mobile: "0100000000" } });
  const customer = await prisma.customer.create({ data: { name: "Walk-in Test", mobile: "0100000001" } });

  return {
    adminId: admin.id,
    managerId: manager.id,
    productId: product.id,
    supplierId: supplier.id,
    customerId: customer.id,
    categoryId: category.id,
    unitId: unit.id,
  };
}

/** Logs in and returns a supertest agent carrying the session cookie plus the fresh CSRF token. */
export async function loginAgent(email: string, password = "password123") {
  const agent = request.agent(app);
  const loginRes = await agent.post("/api/v1/auth/login").send({ email, password });
  if (loginRes.status !== 200) {
    throw new Error(`login failed: ${loginRes.status} ${JSON.stringify(loginRes.body)}`);
  }
  return { agent, csrfToken: loginRes.body.csrf_token as string };
}
