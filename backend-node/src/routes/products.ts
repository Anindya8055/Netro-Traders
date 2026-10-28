import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeProduct } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal, toNumber } from "../utils/money";

export const productsRouter = Router();

async function generateSku(categoryName: string): Promise<string> {
  const prefix = (categoryName.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase()) || "PRD";
  const count = await prisma.product.count({ where: { sku: { startsWith: `${prefix}-` } } });
  return `${prefix}-${String(count + 1).padStart(5, "0")}`;
}

function validatePayload(data: Record<string, unknown>, partial = false): string | null {
  const required = ["name", "category_id", "unit_id", "purchase_price", "selling_price"];
  if (!partial) {
    for (const field of required) {
      const value = data[field];
      if (value === null || value === undefined || value === "") {
        return `'${field}' is required`;
      }
    }
  }
  for (const field of ["purchase_price", "selling_price", "current_stock", "minimum_stock"]) {
    const value = data[field];
    if (value !== undefined && value !== null) {
      const num = Number(value);
      if (Number.isNaN(num)) return `'${field}' must be a number`;
      if (num < 0) return `'${field}' cannot be negative`;
    }
  }
  return null;
}

const includeRelations = { category: true, unit: true, supplier: true };

productsRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where: Prisma.ProductWhereInput = {};

    const search = req.query.search as string | undefined;
    if (search) {
      where.OR = [{ name: { contains: search } }, { sku: { contains: search } }];
    }
    const categoryId = req.query.category_id ? Number(req.query.category_id) : undefined;
    if (categoryId) where.categoryId = categoryId;

    const supplierId = req.query.supplier_id ? Number(req.query.supplier_id) : undefined;
    if (supplierId) where.supplierId = supplierId;

    const minPrice = req.query.min_price !== undefined ? Number(req.query.min_price) : undefined;
    const maxPrice = req.query.max_price !== undefined ? Number(req.query.max_price) : undefined;
    if (minPrice !== undefined || maxPrice !== undefined) {
      where.sellingPrice = {};
      if (minPrice !== undefined) where.sellingPrice.gte = minPrice;
      if (maxPrice !== undefined) where.sellingPrice.lte = maxPrice;
    }

    if ((req.query.active_only ?? "true") === "true") {
      where.isActive = true;
    }

    let products = await prisma.product.findMany({ where, include: includeRelations, orderBy: { name: "asc" } });

    // current_stock vs minimum_stock is a column-to-column comparison Prisma
    // can't express in `where`; filter in memory (fine at shop scale).
    const stockStatus = req.query.stock_status as string | undefined;
    if (stockStatus === "out_of_stock") {
      products = products.filter((p) => toNumber(p.currentStock) <= 0);
    } else if (stockStatus === "low_stock") {
      products = products.filter((p) => toNumber(p.currentStock) > 0 && toNumber(p.currentStock) <= toNumber(p.minimumStock));
    } else if (stockStatus === "in_stock") {
      products = products.filter((p) => toNumber(p.currentStock) > toNumber(p.minimumStock));
    }

    const { page, pageSize, skip, take } = getPagination(req);
    const pageItems = products.slice(skip, skip + take);

    res.json({ items: pageItems.map(serializeProduct), meta: buildMeta(page, pageSize, products.length) });
  })
);

productsRouter.get(
  "/:id",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const product = await prisma.product.findUnique({ where: { id: Number(req.params.id) }, include: includeRelations });
    if (!product) return notFound(res);
    res.json({ item: serializeProduct(product) });
  })
);

productsRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const error = validatePayload(data);
    if (error) return res.status(400).json({ error });

    const category = await prisma.category.findUnique({ where: { id: Number(data.category_id) } });
    if (!category) return res.status(400).json({ error: "Invalid category" });
    const unit = await prisma.unit.findUnique({ where: { id: Number(data.unit_id) } });
    if (!unit) return res.status(400).json({ error: "Invalid unit" });

    try {
      const openingStock = toDecimal(data.current_stock ?? 0);
      const user = (await currentUser(req))!;

      const product = await prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            sku: data.sku || (await generateSku(category.name)),
            name: String(data.name).trim(),
            categoryId: category.id,
            unitId: unit.id,
            purchasePrice: data.purchase_price,
            sellingPrice: data.selling_price,
            currentStock: openingStock,
            minimumStock: data.minimum_stock ?? 0,
            supplierId: data.supplier_id ?? null,
            warehouseLocation: data.warehouse_location ?? null,
            description: data.description ?? null,
          },
          include: includeRelations,
        });

        // Opening stock is a real stock change — a manually counted starting
        // balance, not a purchase — and must still land in the same
        // append-only ledger every other movement does, or the Inventory
        // page's history can never explain where a brand-new product's
        // stock came from.
        if (openingStock.gt(0)) {
          await tx.inventoryLog.create({
            data: {
              productId: created.id,
              movementType: "OPENING",
              quantityChange: openingStock,
              stockAfter: openingStock,
              referenceType: "product",
              referenceId: created.id,
              note: "Opening stock",
              createdById: user.id,
            },
          });
        }

        return created;
      });

      await logActivity(req, "create_product", "product", product.id, product.name);
      res.status(201).json({ item: serializeProduct(product) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "A product with this SKU already exists" });
      }
      throw err;
    }
  })
);

productsRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const data = req.body || {};
    const error = validatePayload(data, true);
    if (error) return res.status(400).json({ error });

    const update: Prisma.ProductUpdateInput = {};

    if ("category_id" in data) {
      const category = await prisma.category.findUnique({ where: { id: Number(data.category_id) } });
      if (!category) return res.status(400).json({ error: "Invalid category" });
      update.category = { connect: { id: category.id } };
    }
    if ("unit_id" in data) {
      const unit = await prisma.unit.findUnique({ where: { id: Number(data.unit_id) } });
      if (!unit) return res.status(400).json({ error: "Invalid unit" });
      update.unit = { connect: { id: unit.id } };
    }
    if ("name" in data) update.name = data.name;
    if ("purchase_price" in data) update.purchasePrice = data.purchase_price;
    if ("selling_price" in data) update.sellingPrice = data.selling_price;
    if ("minimum_stock" in data) update.minimumStock = data.minimum_stock;
    if ("supplier_id" in data) {
      update.supplier = data.supplier_id ? { connect: { id: data.supplier_id } } : { disconnect: true };
    }
    if ("warehouse_location" in data) update.warehouseLocation = data.warehouse_location;
    if ("description" in data) update.description = data.description;
    if ("is_active" in data) update.isActive = data.is_active;
    // current_stock is not directly editable here; use stock adjustments instead.

    try {
      const product = await prisma.product.update({ where: { id }, data: update, include: includeRelations });
      await logActivity(req, "update_product", "product", product.id, product.name);
      res.json({ item: serializeProduct(product) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        return res.status(409).json({ error: "Update failed due to a data conflict" });
      }
      throw err;
    }
  })
);

productsRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return notFound(res);
    await prisma.product.update({ where: { id }, data: { isActive: false } });
    await logActivity(req, "delete_product", "product", id, product.name);
    res.json({ message: "Product deactivated" });
  })
);
