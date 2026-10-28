import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_CATEGORIES = [
  "Brick",
  "Cement",
  "Steel Rod",
  "Sand",
  "Stone",
  "Tiles",
  "Paint",
  "Pipes",
  "Electrical",
  "Others",
];

const DEFAULT_UNITS: [string, string][] = [
  ["Piece", "pc"],
  ["Bag", "bag"],
  ["Ton", "ton"],
  ["Kilogram", "kg"],
  ["Cubic Feet", "cft"],
  ["Cubic Meter", "cbm"],
  ["Truck", "truck"],
  ["Liter", "ltr"],
  ["Box", "box"],
  ["Roll", "roll"],
];

async function main() {
  for (const name of DEFAULT_CATEGORIES) {
    const existing = await prisma.category.findUnique({ where: { name } });
    if (!existing) {
      await prisma.category.create({ data: { name, isDefault: true } });
    }
  }

  for (const [name, abbreviation] of DEFAULT_UNITS) {
    const existing = await prisma.unit.findUnique({ where: { name } });
    if (!existing) {
      await prisma.unit.create({ data: { name, abbreviation } });
    }
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!settings) {
    await prisma.settings.create({ data: { id: 1, shopName: "Construction Materials Shop" } });
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@example.com";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    if (!adminPassword) {
      throw new Error("SEED_ADMIN_PASSWORD environment variable must be set to create the initial admin user.");
    }
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: { fullName: "System Admin", email: adminEmail, role: "ADMIN", passwordHash },
    });
    console.log(`Created admin user: ${adminEmail}`);
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
