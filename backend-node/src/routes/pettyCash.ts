import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializePettyCashTopUp } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal, toNumber } from "../utils/money";

export const pettyCashRouter = Router();

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** The fund's live balance — every top-up in, minus every expense actually
 * spent against it. Computed on the fly rather than stored, so it can never
 * drift out of sync with the expense rows that draw it down. Deliberately
 * not date-scoped, same reasoning as Cash in Hand: a balance is not a flow. */
async function computePettyCashBalance(): Promise<Prisma.Decimal> {
  const [topUps, spent] = await Promise.all([
    prisma.pettyCashTopUp.aggregate({ _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { fundedByPettyCash: true }, _sum: { amount: true } }),
  ]);
  return toDecimal(topUps._sum.amount ?? 0).minus(toDecimal(spent._sum.amount ?? 0));
}

pettyCashRouter.get(
  "/balance",
  loginRequired(),
  wrapAsync(async (_req, res) => {
    const balance = await computePettyCashBalance();
    res.json({ balance: toNumber(balance) });
  })
);

pettyCashRouter.get(
  "/topups",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total, balance] = await Promise.all([
      prisma.pettyCashTopUp.findMany({
        include: { createdBy: true },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
      }),
      prisma.pettyCashTopUp.count(),
      computePettyCashBalance(),
    ]);
    res.json({
      items: items.map(serializePettyCashTopUp),
      meta: buildMeta(page, pageSize, total),
      balance: toNumber(balance),
    });
  })
);

pettyCashRouter.post(
  "/topups",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const amount = toDecimal(data.amount);
    if (amount.lte(0)) return res.status(400).json({ error: "Amount must be greater than zero" });

    let date: Date;
    try {
      date = data.date ? parseDateOnly(data.date) : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
      if (Number.isNaN(date.getTime())) throw new Error("invalid");
    } catch {
      return res.status(400).json({ error: "Invalid date" });
    }

    const user = (await currentUser(req))!;
    const topUp = await prisma.pettyCashTopUp.create({
      data: { amount, date, note: data.note ?? null, createdById: user.id },
      include: { createdBy: true },
    });
    await logActivity(req, "petty_cash_topup", "petty_cash", topUp.id, `+${amount.toFixed(2)}`);
    res.status(201).json({ item: serializePettyCashTopUp(topUp) });
  })
);

pettyCashRouter.delete(
  "/topups/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const topUp = await prisma.pettyCashTopUp.findUnique({ where: { id } });
    if (!topUp) return notFound(res);
    await prisma.pettyCashTopUp.delete({ where: { id } });
    await logActivity(req, "delete_petty_cash_topup", "petty_cash", id, `-${toNumber(topUp.amount).toFixed(2)}`);
    res.json({ message: "Top-up deleted" });
  })
);
