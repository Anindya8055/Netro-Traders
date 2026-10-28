import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeUnit } from "../serializers";
import { notFound } from "../utils/notFound";
import { wrapAsync } from "../utils/wrapAsync";

export const unitsRouter = Router();

unitsRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const units = await prisma.unit.findMany({ orderBy: { name: "asc" } });
    res.json({ items: units.map(serializeUnit) });
  })
);

unitsRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const name = String(req.body?.name || "").trim();
    const abbreviation = String(req.body?.abbreviation || "").trim();
    if (!name || !abbreviation) {
      return res.status(400).json({ error: "Unit name and abbreviation are required" });
    }
    try {
      const unit = await prisma.unit.create({ data: { name, abbreviation } });
      await logActivity(req, "create_unit", "unit", unit.id, name);
      res.status(201).json({ item: serializeUnit(unit) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "Unit already exists" });
      }
      throw err;
    }
  })
);

unitsRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const unit = await prisma.unit.findUnique({ where: { id } });
    if (!unit) return notFound(res);
    await prisma.unit.delete({ where: { id } });
    await logActivity(req, "delete_unit", "unit", id, unit.name);
    res.json({ message: "Unit deleted" });
  })
);
