import { Router } from "express";
import { Prisma, InvestmentType, RepaymentType } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeInvestment, serializeInvestmentRepayment, serializeInvestor } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal } from "../utils/money";
import { investmentTypeFromApi, isValidInvestmentType } from "../utils/enums";

export const investmentsRouter = Router();

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** Finds the investor by phone (the account key) or creates one. A repeat
 * contribution from the same number always lands on the same account,
 * regardless of what name is typed this time — the name only updates the
 * investor record on first creation, never silently overwritten after. */
async function resolveInvestor(mobile: string, name: string) {
  const existing = await prisma.investor.findUnique({ where: { mobile } });
  if (existing) return existing;
  return prisma.investor.create({ data: { name, mobile } });
}

investmentsRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where: Prisma.InvestmentWhereInput = {};
    const dateFrom = req.query.date_from as string | undefined;
    const dateTo = req.query.date_to as string | undefined;
    if (dateFrom || dateTo) {
      where.investmentDate = {};
      if (dateFrom) where.investmentDate.gte = parseDateOnly(dateFrom);
      if (dateTo) where.investmentDate.lte = parseDateOnly(dateTo);
    }
    const type = req.query.type as string | undefined;
    if (type) {
      if (!isValidInvestmentType(type)) return res.status(400).json({ error: "Invalid investment type" });
      where.type = investmentTypeFromApi(type);
    }

    const [totalAmount, byType, { page, pageSize, skip, take }] = [
      await prisma.investment.aggregate({ where, _sum: { amount: true } }),
      await prisma.investment.groupBy({ by: ["type"], where, _sum: { amount: true } }),
      getPagination(req),
    ];

    const [items, total] = await Promise.all([
      prisma.investment.findMany({
        where,
        include: { createdBy: true, investor: true },
        orderBy: [{ investmentDate: "desc" }, { id: "desc" }],
        skip,
        take,
      }),
      prisma.investment.count({ where }),
    ]);

    const totalsByType: Record<string, number> = { investor: 0, bank_loan: 0, others: 0 };
    const typeKeys: Record<InvestmentType, string> = {
      [InvestmentType.INVESTOR]: "investor",
      [InvestmentType.BANK_LOAN]: "bank_loan",
      [InvestmentType.OTHERS]: "others",
    };
    for (const row of byType) {
      totalsByType[typeKeys[row.type]] = Number(row._sum.amount ?? 0);
    }

    // One grouped query for the whole page instead of a per-row lookup, then
    // joined in memory — the same shape used by the report aggregations.
    const principalRepaid = items.length
      ? await prisma.investmentRepayment.groupBy({
          by: ["investmentId"],
          where: { investmentId: { in: items.map((i) => i.id) }, type: RepaymentType.PRINCIPAL },
          _sum: { amount: true },
        })
      : [];
    const repaidMap = new Map(principalRepaid.map((r) => [r.investmentId, Number(r._sum.amount ?? 0)]));

    res.json({
      items: items.map((investment) => {
        const repaid = repaidMap.get(investment.id) ?? 0;
        return {
          ...serializeInvestment(investment),
          total_repaid_principal: repaid,
          outstanding_principal: Number(investment.amount) - repaid,
        };
      }),
      meta: buildMeta(page, pageSize, total),
      totals: {
        count: total,
        total_amount: Number(totalAmount._sum.amount ?? 0),
        total_investor: totalsByType.investor,
        total_bank_loan: totalsByType.bank_loan,
        total_others: totalsByType.others,
      },
    });
  })
);

investmentsRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const typeStr = String(data.type || "").trim().toLowerCase();
    if (!isValidInvestmentType(typeStr)) {
      return res.status(400).json({ error: "Invalid investment type" });
    }
    const type = investmentTypeFromApi(typeStr);

    const sourceName = String(data.source_name || "").trim();
    if (!sourceName) return res.status(400).json({ error: "Source name is required" });

    let investorId: number | null = null;
    if (type === InvestmentType.INVESTOR) {
      const phone = String(data.phone || "").trim();
      if (!phone) return res.status(400).json({ error: "Phone number is required for an investor" });
      const investor = await resolveInvestor(phone, sourceName);
      investorId = investor.id;
    }

    const loanType = type === InvestmentType.BANK_LOAN ? String(data.loan_type || "").trim() || null : null;

    const amount = toDecimal(data.amount);
    if (amount.lte(0)) return res.status(400).json({ error: "Amount must be greater than zero" });

    let interestRate: Prisma.Decimal | null = null;
    if (data.interest_rate !== undefined && data.interest_rate !== null && data.interest_rate !== "") {
      interestRate = toDecimal(data.interest_rate);
      if (interestRate.lt(0)) return res.status(400).json({ error: "Interest rate cannot be negative" });
    }

    let investmentDate: Date;
    try {
      investmentDate = data.investment_date
        ? parseDateOnly(data.investment_date)
        : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
      if (Number.isNaN(investmentDate.getTime())) throw new Error("invalid");
    } catch {
      return res.status(400).json({ error: "Invalid investment date" });
    }

    const user = (await currentUser(req))!;
    const investment = await prisma.investment.create({
      data: {
        type,
        sourceName,
        investorId,
        loanType,
        amount,
        interestRate,
        investmentDate,
        notes: data.notes ?? null,
        createdById: user.id,
      },
      include: { createdBy: true, investor: true },
    });
    await logActivity(req, "create_investment", "investment", investment.id, sourceName);
    res.status(201).json({ item: serializeInvestment(investment) });
  })
);

investmentsRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.investment.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const data = req.body || {};
    const update: Prisma.InvestmentUpdateInput = {};
    let effectiveType = existing.type;

    if ("type" in data) {
      const typeStr = String(data.type || "").trim().toLowerCase();
      if (!isValidInvestmentType(typeStr)) {
        return res.status(400).json({ error: "Invalid investment type" });
      }
      effectiveType = investmentTypeFromApi(typeStr);
      update.type = effectiveType;
      // Switching away from investor/bank-loan drops the field that only
      // made sense for the old type, rather than leaving a stale value.
      if (effectiveType !== InvestmentType.INVESTOR) update.investor = { disconnect: true };
      if (effectiveType !== InvestmentType.BANK_LOAN) update.loanType = null;
    }

    if ("source_name" in data) {
      const sourceName = String(data.source_name || "").trim();
      if (!sourceName) return res.status(400).json({ error: "Source name is required" });
      update.sourceName = sourceName;
    }

    if ("phone" in data) {
      if (effectiveType !== InvestmentType.INVESTOR) {
        return res.status(400).json({ error: "Phone number only applies to investor entries" });
      }
      const phone = String(data.phone || "").trim();
      if (!phone) return res.status(400).json({ error: "Phone number is required for an investor" });
      const name = "source_name" in data ? String(data.source_name).trim() : existing.sourceName;
      const investor = await resolveInvestor(phone, name);
      update.investor = { connect: { id: investor.id } };
    }

    if ("loan_type" in data) {
      if (effectiveType !== InvestmentType.BANK_LOAN) {
        return res.status(400).json({ error: "Loan type only applies to bank loan entries" });
      }
      update.loanType = String(data.loan_type || "").trim() || null;
    }

    if ("amount" in data) {
      const amount = toDecimal(data.amount);
      if (amount.lte(0)) return res.status(400).json({ error: "Amount must be greater than zero" });
      // Editing the principal down below what has already been repaid would
      // leave the outstanding balance negative, the same invariant the
      // repayment endpoint protects.
      const alreadyRepaid = await prisma.investmentRepayment.aggregate({
        where: { investmentId: id, type: RepaymentType.PRINCIPAL },
        _sum: { amount: true },
      });
      const repaid = toDecimal(alreadyRepaid._sum.amount ?? 0);
      if (amount.lt(repaid)) {
        return res
          .status(400)
          .json({ error: `Amount cannot be less than the ${repaid.toFixed(2)} of principal already repaid` });
      }
      update.amount = amount;
    }

    if ("interest_rate" in data) {
      if (data.interest_rate === null || data.interest_rate === "") {
        update.interestRate = null;
      } else {
        const interestRate = toDecimal(data.interest_rate);
        if (interestRate.lt(0)) return res.status(400).json({ error: "Interest rate cannot be negative" });
        update.interestRate = interestRate;
      }
    }

    if ("investment_date" in data) {
      const parsed = parseDateOnly(data.investment_date);
      if (Number.isNaN(parsed.getTime())) return res.status(400).json({ error: "Invalid investment date" });
      update.investmentDate = parsed;
    }

    if ("notes" in data) update.notes = data.notes;

    const investment = await prisma.investment.update({
      where: { id },
      data: update,
      include: { createdBy: true, investor: true },
    });
    await logActivity(req, "update_investment", "investment", investment.id, investment.sourceName);
    res.json({ item: serializeInvestment(investment) });
  })
);

investmentsRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const investment = await prisma.investment.findUnique({ where: { id } });
    if (!investment) return notFound(res);
    await prisma.investment.delete({ where: { id } });
    await logActivity(req, "delete_investment", "investment", id, investment.sourceName);
    res.json({ message: "Investment deleted" });
  })
);

investmentsRouter.get(
  "/:id/repayments",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const investment = await prisma.investment.findUnique({ where: { id } });
    if (!investment) return notFound(res);

    const repayments = await prisma.investmentRepayment.findMany({
      where: { investmentId: id },
      include: { createdBy: true },
      orderBy: [{ repaymentDate: "desc" }, { id: "desc" }],
    });

    const repaidPrincipal = repayments
      .filter((r) => r.type === RepaymentType.PRINCIPAL)
      .reduce((sum, r) => sum.plus(toDecimal(r.amount)), new Prisma.Decimal(0));

    res.json({
      items: repayments.map(serializeInvestmentRepayment),
      totals: {
        total_repaid_principal: Number(repaidPrincipal),
        outstanding_principal: Number(toDecimal(investment.amount).minus(repaidPrincipal)),
        total_repaid_interest: Number(
          repayments
            .filter((r) => r.type === RepaymentType.INTEREST)
            .reduce((sum, r) => sum.plus(toDecimal(r.amount)), new Prisma.Decimal(0))
        ),
      },
    });
  })
);

investmentsRouter.post(
  "/:id/repayments",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const investment = await prisma.investment.findUnique({ where: { id } });
    if (!investment) return notFound(res);

    const data = req.body || {};
    const typeStr = String(data.type || "").trim().toUpperCase();
    if (typeStr !== RepaymentType.PRINCIPAL && typeStr !== RepaymentType.INTEREST) {
      return res.status(400).json({ error: "Invalid repayment type" });
    }
    const type = typeStr as RepaymentType;

    const amount = toDecimal(data.amount);
    if (amount.lte(0)) return res.status(400).json({ error: "Amount must be greater than zero" });

    let repaymentDate: Date;
    try {
      repaymentDate = data.repayment_date
        ? parseDateOnly(data.repayment_date)
        : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
      if (Number.isNaN(repaymentDate.getTime())) throw new Error("invalid");
    } catch {
      return res.status(400).json({ error: "Invalid repayment date" });
    }

    if (type === RepaymentType.PRINCIPAL) {
      // Principal can only ever be retired down to zero. Letting it go past
      // the invested amount would drive the outstanding balance negative and
      // reverse the sign of downstream interest accrual.
      const alreadyRepaid = await prisma.investmentRepayment.aggregate({
        where: { investmentId: id, type: RepaymentType.PRINCIPAL },
        _sum: { amount: true },
      });
      const remaining = toDecimal(investment.amount).minus(toDecimal(alreadyRepaid._sum.amount ?? 0));
      if (amount.gt(remaining)) {
        return res
          .status(400)
          .json({ error: `Principal repayment exceeds the remaining balance of ${remaining.toFixed(2)}` });
      }
    }

    const user = (await currentUser(req))!;
    const repayment = await prisma.investmentRepayment.create({
      data: {
        investmentId: id,
        type,
        amount,
        repaymentDate,
        notes: data.notes ?? null,
        createdById: user.id,
      },
      include: { createdBy: true },
    });
    await logActivity(req, "create_investment_repayment", "investment", id, investment.sourceName);
    res.status(201).json({ item: serializeInvestmentRepayment(repayment) });
  })
);

investmentsRouter.delete(
  "/:id/repayments/:repaymentId",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const repaymentId = Number(req.params.repaymentId);
    const repayment = await prisma.investmentRepayment.findUnique({ where: { id: repaymentId } });
    if (!repayment || repayment.investmentId !== id) return notFound(res);

    const investment = await prisma.investment.findUnique({ where: { id } });
    await prisma.investmentRepayment.delete({ where: { id: repaymentId } });
    await logActivity(req, "delete_investment_repayment", "investment", id, investment?.sourceName ?? "");
    res.json({ message: "Repayment deleted" });
  })
);
