import { prisma } from "../prisma";
import type { Settings } from "@prisma/client";

export async function getSettingsOrDefault(): Promise<Settings> {
  const existing = await prisma.settings.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return prisma.settings.create({ data: { id: 1 } });
}
