import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeProduct, serializeInventoryLog, serializeStockAdjustment } from "../serializers";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal, toNumber } from "../utils/money";
import { adjustmentReasonFromApi } from "../utils/enums";
import { AdjustmentReason } from "@prisma/client";

export const inventoryRouter = Router();

inventoryRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where = { isActive: true };
    const { page, pageSize, skip, take } = getPagination(req);
    const [products, total] = await Promise.all([
      prisma.product.findMany({ where, orderBy: { name: "asc" }, skip, take }),
      prisma.product.count({ where }),
    ]);
    const items = products.map((p) => {
      const currentStock = toNumber(p.currentStock);
      const reservedStock = toNumber(p.reservedStock);
      const minimumStock = toNumber(p.minimumStock);
      const stockStatus = currentStock <= 0 ? "out_of_stock" : currentStock <= minimumStock ? "low_stock" : "in_stock";
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        current_stock: currentStock,
        reserved_stock: reservedStock,
        available_stock: currentStock - reservedStock,
        minimum_stock: minimumStock,
        stock_status: stockStatus,
        warehouse_location: p.warehouseLocation,
      };
    });
    res.json({ items, meta: buildMeta(page, pageSize, total) });
  })
);

inventoryRouter.get(
  "/alerts",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const [lowStock, outOfStock] = await Promise.all([
      prisma.$queryRaw<{ id: number }[]>(
        Prisma.sql`SELECT id FROM products WHERE is_active = 1 AND current_stock > 0 AND current_stock <= minimum_stock`
      ),
      prisma.product.findMany({ where: { isActive: true, currentStock: { lte: 0 } }, include: { category: true, unit: true, supplier: true } }),
    ]);
    const lowStockProducts = await prisma.product.findMany({
      where: { id: { in: lowStock.map((r) => r.id) } },
      include: { category: true, unit: true, supplier: true },
    });
    res.json({
      low_stock: lowStockProducts.map(serializeProduct),
      out_of_stock: outOfStock.map(serializeProduct),
    });
  })
);

inventoryRouter.get(
  "/logs",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where: Prisma.InventoryLogWhereInput = {};
    const productId = req.query.product_id ? Number(req.query.product_id) : undefined;
    if (productId) where.productId = productId;
    const movementType = req.query.movement_type as string | undefined;
    if (movementType) where.movementType = movementType.toUpperCase() as never;

    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.inventoryLog.findMany({
        where,
        include: { product: true, createdBy: true },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.inventoryLog.count({ where }),
    ]);
    res.json({ items: items.map(serializeInventoryLog), meta: buildMeta(page, pageSize, total) });
  })
);

inventoryRouter.post(
  "/adjustments",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const product = await prisma.product.findUnique({ where: { id: Number(data.product_id) } });
    if (!product) return res.status(400).json({ error: "Invalid product" });

    const quantityChange = toDecimal(data.quantity_change);
    if (quantityChange.eq(0)) return res.status(400).json({ error: "Quantity change cannot be zero" });

    const reasonStr = String(data.reason || "");
    if (!Object.values(AdjustmentReason).includes(reasonStr.toUpperCase() as AdjustmentReason)) {
      return res.status(400).json({ error: "Invalid adjustment reason" });
    }
    const reason = adjustmentReasonFromApi(reasonStr);

    const newStock = toDecimal(product.currentStock).plus(quantityChange);
    if (newStock.lt(0)) return res.status(400).json({ error: "Adjustment would result in negative stock" });

    const user = (await currentUser(req))!;

    const [adjustment] = await prisma.$transaction([
      prisma.stockAdjustment.create({
        data: {
          productId: product.id,
          quantityChange,
          reason,
          note: data.note ?? null,
          createdById: user.id,
        },
      }),
    ]);

    await prisma.product.update({ where: { id: product.id }, data: { currentStock: newStock } });
    await prisma.inventoryLog.create({
      data: {
        productId: product.id,
        movementType: reason === "DAMAGE" ? "DAMAGE" : "ADJUSTMENT",
        quantityChange,
        stockAfter: newStock,
        referenceType: "adjustment",
        referenceId: adjustment.id,
        note: data.note ?? null,
        createdById: user.id,
      },
    });

    await logActivity(req, "stock_adjustment", "product", product.id, `${quantityChange.toString()} (${reasonStr.toLowerCase()})`);

    const updatedProduct = await prisma.product.findUnique({
      where: { id: product.id },
      include: { category: true, unit: true, supplier: true },
    });
    const adjustmentWithRelations = await prisma.stockAdjustment.findUnique({
      where: { id: adjustment.id },
      include: { product: true, createdBy: true },
    });

    res.status(201).json({
      item: serializeStockAdjustment(adjustmentWithRelations!),
      product: serializeProduct(updatedProduct!),
    });
  })
);
