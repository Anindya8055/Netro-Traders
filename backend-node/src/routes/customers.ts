import { Router } from "express";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeCustomer, serializeSale } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toNumber } from "../utils/money";
import { getReturnsGoodsValueByCustomer } from "../utils/returns";

export const customersRouter = Router();

customersRouter.get(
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
      prisma.customer.findMany({ where, orderBy: { name: "asc" }, skip, take }),
      prisma.customer.count({ where }),
    ]);
    res.json({ items: items.map(serializeCustomer), meta: buildMeta(page, pageSize, total) });
  })
);

customersRouter.get(
  "/:id",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) return notFound(res);

    // total_spent uses items_total, not grand_total: grand_total bakes in
    // whatever due was carried forward from the customer's prior invoice,
    // so summing grand_total across their history double-counts that debt.
    // RETURNED is included alongside COMPLETED so a fully-returned sale's
    // total is still counted in, to be netted below against that customer's
    // returns — mirrors computeRecords / /reports/customers.
    const [agg, returnsByCustomer] = await Promise.all([
      prisma.sale.aggregate({
        where: { customerId: id, status: { in: ["COMPLETED", "RETURNED"] } },
        _count: { id: true },
        _sum: { itemsTotal: true, amountPaid: true },
      }),
      getReturnsGoodsValueByCustomer(),
    ]);
    const returned = returnsByCustomer.get(id)?.toNumber() ?? 0;

    res.json({
      item: {
        ...serializeCustomer(customer),
        summary: {
          total_orders: agg._count.id,
          total_spent: toNumber(agg._sum.itemsTotal) - returned,
          total_paid: toNumber(agg._sum.amountPaid),
          outstanding_due: toNumber(customer.previousDue),
        },
      },
    });
  })
);

customersRouter.get(
  "/:id/sales",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const exists = await prisma.customer.findUnique({ where: { id } });
    if (!exists) return notFound(res);

    const { page, pageSize, skip, take } = getPagination(req);
    const where = { customerId: id };
    const [items, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: { items: { include: { product: true } }, customer: true, createdBy: true },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.sale.count({ where }),
    ]);
    res.json({
      items: items.map((s) => serializeSale(s, true)),
      meta: buildMeta(page, pageSize, total),
    });
  })
);

customersRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const name = String(data.name || "").trim();
    const mobile = String(data.mobile || "").trim();
    if (!name || !mobile) {
      return res.status(400).json({ error: "Customer name and mobile are required" });
    }
    const customer = await prisma.customer.create({
      data: { name, mobile, previousDue: data.previous_due ?? 0 },
    });
    await logActivity(req, "create_customer", "customer", customer.id, name);
    res.status(201).json({ item: serializeCustomer(customer) });
  })
);

customersRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const data = req.body || {};
    const update: Record<string, unknown> = {};
    for (const field of ["name", "mobile"] as const) {
      if (field in data) update[field] = data[field];
    }
    if ("previous_due" in data) update.previousDue = data.previous_due;

    const customer = await prisma.customer.update({ where: { id }, data: update });
    await logActivity(req, "update_customer", "customer", customer.id, customer.name);
    res.json({ item: serializeCustomer(customer) });
  })
);

customersRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) return notFound(res);
    await prisma.customer.update({ where: { id }, data: { isActive: false } });
    await logActivity(req, "delete_customer", "customer", id, customer.name);
    res.json({ message: "Customer deactivated" });
  })
);
