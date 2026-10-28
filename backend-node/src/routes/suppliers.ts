import { Router } from "express";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeSupplier, serializePurchase } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toNumber } from "../utils/money";

export const suppliersRouter = Router();

suppliersRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const search = req.query.search as string | undefined;
    const where = {
      isActive: true,
      ...(search ? { OR: [{ name: { contains: search } }, { mobile: { contains: search } }] } : {}),
    };
    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.supplier.findMany({ where, orderBy: { name: "asc" }, skip, take }),
      prisma.supplier.count({ where }),
    ]);
    res.json({ items: items.map(serializeSupplier), meta: buildMeta(page, pageSize, total) });
  })
);

suppliersRouter.get(
  "/:id",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) return notFound(res);

    // total_spent uses items_total, not grand_total: grand_total bakes in
    // whatever due was carried forward from the supplier's prior invoice,
    // so summing grand_total across their history would double-count that
    // debt.
    const agg = await prisma.purchase.aggregate({
      where: { supplierId: id, status: "COMPLETED" },
      _count: { id: true },
      _sum: { itemsTotal: true, amountPaid: true },
    });

    res.json({
      item: {
        ...serializeSupplier(supplier),
        summary: {
          total_orders: agg._count.id,
          total_spent: toNumber(agg._sum.itemsTotal),
          total_paid: toNumber(agg._sum.amountPaid),
          outstanding_due: toNumber(supplier.previousDue),
        },
      },
    });
  })
);

suppliersRouter.get(
  "/:id/purchases",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const exists = await prisma.supplier.findUnique({ where: { id } });
    if (!exists) return notFound(res);

    const { page, pageSize, skip, take } = getPagination(req);
    const where = { supplierId: id };
    const [items, total] = await Promise.all([
      prisma.purchase.findMany({
        where,
        include: { items: { include: { product: true } }, supplier: true, createdBy: true },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.purchase.count({ where }),
    ]);
    res.json({
      items: items.map((p) => serializePurchase(p, true)),
      meta: buildMeta(page, pageSize, total),
    });
  })
);

suppliersRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const name = String(data.name || "").trim();
    const mobile = String(data.mobile || "").trim();
    if (!name || !mobile) {
      return res.status(400).json({ error: "Supplier name and mobile are required" });
    }
    const supplier = await prisma.supplier.create({
      data: {
        name,
        mobile,
        email: data.email ?? null,
        address: data.address ?? null,
        previousDue: data.previous_due ?? 0,
      },
    });
    await logActivity(req, "create_supplier", "supplier", supplier.id, name);
    res.status(201).json({ item: serializeSupplier(supplier) });
  })
);

suppliersRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const data = req.body || {};
    const update: Record<string, unknown> = {};
    for (const field of ["name", "mobile", "email", "address"] as const) {
      if (field in data) update[field] = data[field];
    }
    if ("previous_due" in data) update.previousDue = data.previous_due;

    const supplier = await prisma.supplier.update({ where: { id }, data: update });
    await logActivity(req, "update_supplier", "supplier", supplier.id, supplier.name);
    res.json({ item: serializeSupplier(supplier) });
  })
);

suppliersRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) return notFound(res);
    await prisma.supplier.update({ where: { id }, data: { isActive: false } });
    await logActivity(req, "delete_supplier", "supplier", id, supplier.name);
    res.json({ message: "Supplier deactivated" });
  })
);
