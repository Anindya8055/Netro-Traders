import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeCategory } from "../serializers";
import { notFound } from "../utils/notFound";
import { wrapAsync } from "../utils/wrapAsync";

export const categoriesRouter = Router();

categoriesRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });
    res.json({ items: categories.map(serializeCategory) });
  })
);

categoriesRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ error: "Category name is required" });

    try {
      const category = await prisma.category.create({
        data: { name, description: req.body?.description ?? null },
      });
      await logActivity(req, "create_category", "category", category.id, name);
      res.status(201).json({ item: serializeCategory(category) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "Category already exists" });
      }
      throw err;
    }
  })
);

categoriesRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const name = String(req.body?.name ?? existing.name).trim();
    if (!name) return res.status(400).json({ error: "Category name is required" });

    try {
      const category = await prisma.category.update({
        where: { id },
        data: { name, description: req.body?.description ?? existing.description },
      });
      await logActivity(req, "update_category", "category", category.id, name);
      res.json({ item: serializeCategory(category) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "Category name already in use" });
      }
      throw err;
    }
  })
);

categoriesRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const category = await prisma.category.findUnique({ where: { id }, include: { products: true } });
    if (!category) return notFound(res);
    if (category.isDefault) {
      return res.status(400).json({ error: "Default categories cannot be deleted" });
    }
    if (category.products.length > 0) {
      return res.status(400).json({ error: "Cannot delete a category that has products" });
    }
    await prisma.category.delete({ where: { id } });
    await logActivity(req, "delete_category", "category", id, category.name);
    res.json({ message: "Category deleted" });
  })
);
