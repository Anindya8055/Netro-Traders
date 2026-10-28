import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeExpense } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal } from "../utils/money";
import { EXPENSE_CATEGORIES } from "../utils/expenseCategories";
import { isValidPaymentMethod, paymentMethodFromApi } from "../utils/enums";

export const expensesRouter = Router();

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

expensesRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where: Prisma.ExpenseWhereInput = {};
    const dateFrom = req.query.date_from as string | undefined;
    const dateTo = req.query.date_to as string | undefined;
    if (dateFrom || dateTo) {
      where.expenseDate = {};
      if (dateFrom) where.expenseDate.gte = parseDateOnly(dateFrom);
      if (dateTo) where.expenseDate.lte = parseDateOnly(dateTo);
    }
    const category = req.query.category as string | undefined;
    if (category) where.category = category;
    const periodType = req.query.period_type as string | undefined;
    if (periodType) where.periodType = periodType;

    const totalAmount = await prisma.expense.aggregate({ where, _sum: { amount: true } });
    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.expense.findMany({
        where,
        include: { createdBy: true },
        orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
        skip,
        take,
      }),
      prisma.expense.count({ where }),
    ]);

    res.json({
      items: items.map(serializeExpense),
      meta: buildMeta(page, pageSize, total),
      totals: { count: total, total_amount: Number(totalAmount._sum.amount ?? 0) },
    });
  })
);

expensesRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const periodType = String(data.period_type || "daily").trim().toLowerCase();
    if (!(periodType in EXPENSE_CATEGORIES)) {
      return res.status(400).json({ error: "Invalid expense period" });
    }

    // The dropdown offers a fixed preset per period, but "Others" is
    // deliberately an escape hatch: the client submits whatever name the
    // user typed for it, not the literal word "Others" — category is free
    // text in the database and was never meant to be a closed enum, so
    // anything non-empty is accepted here rather than re-validated against
    // the preset list.
    const category = String(data.category || "").trim().slice(0, 100);
    if (!category) return res.status(400).json({ error: "Category is required" });

    const amount = toDecimal(data.amount);
    if (amount.lte(0)) return res.status(400).json({ error: "Amount must be greater than zero" });

    if (data.payment_method !== undefined && !isValidPaymentMethod(String(data.payment_method))) {
      return res.status(400).json({ error: "Invalid payment method" });
    }
    const paymentMethod = paymentMethodFromApi(String(data.payment_method || "cash"));

    let expenseDate: Date;
    try {
      expenseDate = data.expense_date ? parseDateOnly(data.expense_date) : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
      if (Number.isNaN(expenseDate.getTime())) throw new Error("invalid");
    } catch {
      return res.status(400).json({ error: "Invalid expense date" });
    }

    const user = (await currentUser(req))!;
    const expense = await prisma.expense.create({
      data: {
        periodType,
        category,
        amount,
        paymentMethod,
        fundedByPettyCash: Boolean(data.funded_by_petty_cash),
        expenseDate,
        notes: data.notes ?? null,
        createdById: user.id,
      },
      include: { createdBy: true },
    });
    await logActivity(req, "create_expense", "expense", expense.id, category);
    res.status(201).json({ item: serializeExpense(expense) });
  })
);

expensesRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const data = req.body || {};
    let periodType = existing.periodType;
    const update: Prisma.ExpenseUpdateInput = {};

    if ("period_type" in data) {
      periodType = String(data.period_type || "").trim().toLowerCase();
      if (!(periodType in EXPENSE_CATEGORIES)) {
        return res.status(400).json({ error: "Invalid expense period" });
      }
      update.periodType = periodType;
    }

    if ("category" in data) {
      // Same free-text acceptance as create — see the note there.
      const category = String(data.category || "").trim().slice(0, 100);
      if (!category) return res.status(400).json({ error: "Category is required" });
      update.category = category;
    }

    if ("amount" in data) {
      const amount = toDecimal(data.amount);
      if (amount.lte(0)) return res.status(400).json({ error: "Amount must be greater than zero" });
      update.amount = amount;
    }

    if ("payment_method" in data) {
      if (!isValidPaymentMethod(String(data.payment_method))) {
        return res.status(400).json({ error: "Invalid payment method" });
      }
      update.paymentMethod = paymentMethodFromApi(String(data.payment_method));
    }

    if ("funded_by_petty_cash" in data) {
      update.fundedByPettyCash = Boolean(data.funded_by_petty_cash);
    }

    if ("expense_date" in data) {
      const parsed = parseDateOnly(data.expense_date);
      if (Number.isNaN(parsed.getTime())) return res.status(400).json({ error: "Invalid expense date" });
      update.expenseDate = parsed;
    }

    if ("notes" in data) update.notes = data.notes;

    const expense = await prisma.expense.update({ where: { id }, data: update, include: { createdBy: true } });
    await logActivity(req, "update_expense", "expense", expense.id, expense.category);
    res.json({ item: serializeExpense(expense) });
  })
);

expensesRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) return notFound(res);
    await prisma.expense.delete({ where: { id } });
    await logActivity(req, "delete_expense", "expense", id, expense.category);
    res.json({ message: "Expense deleted" });
  })
);
