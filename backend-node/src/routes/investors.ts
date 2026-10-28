import { Router } from "express";
import { RepaymentType } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired } from "../middleware/auth";
import { serializeInvestor, serializeInvestment } from "../serializers";
import { notFound } from "../utils/notFound";
import { wrapAsync } from "../utils/wrapAsync";
import { toNumber } from "../utils/money";

export const investorsRouter = Router();

investorsRouter.get(
  "/:id",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const investor = await prisma.investor.findUnique({ where: { id } });
    if (!investor) return notFound(res);

    const investments = await prisma.investment.findMany({
      where: { investorId: id },
      include: { createdBy: true, investor: true },
      orderBy: [{ investmentDate: "desc" }, { id: "desc" }],
    });
    const investmentIds = investments.map((i) => i.id);

    const principalRepaid = investmentIds.length
      ? await prisma.investmentRepayment.groupBy({
          by: ["investmentId"],
          where: { investmentId: { in: investmentIds }, type: RepaymentType.PRINCIPAL },
          _sum: { amount: true },
        })
      : [];
    const repaidMap = new Map(principalRepaid.map((r) => [r.investmentId, toNumber(r._sum.amount ?? 0)]));

    const totalInvested = investments.reduce((sum, i) => sum + toNumber(i.amount), 0);
    const totalWithdrawn = [...repaidMap.values()].reduce((sum, v) => sum + v, 0);

    res.json({
      item: {
        ...serializeInvestor(investor),
        summary: {
          total_contributions: investments.length,
          // Every taka they've ever put in, across every investment linked
          // to this account — not just the most recent one.
          total_invested: totalInvested,
          // Principal actually paid back out to them so far, summed the
          // same way (interest/profit-share payouts are tracked per
          // investment, not folded into this running-balance figure).
          total_withdrawn: totalWithdrawn,
          outstanding_balance: totalInvested - totalWithdrawn,
        },
        investments: investments.map((investment) => {
          const repaid = repaidMap.get(investment.id) ?? 0;
          return {
            ...serializeInvestment(investment),
            total_repaid_principal: repaid,
            outstanding_principal: toNumber(investment.amount) - repaid,
          };
        }),
      },
    });
  })
);
