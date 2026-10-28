import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired } from "../middleware/auth";
import { serializeSaleReturn } from "../serializers";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";

export const returnsRouter = Router();

const saleReturnInclude = {
  sale: true,
  customer: true,
  createdBy: true,
  items: { include: { product: true } },
} satisfies Prisma.SaleReturnInclude;

returnsRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.saleReturn.findMany({ include: saleReturnInclude, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.saleReturn.count(),
    ]);
    res.json({ items: items.map((r) => serializeSaleReturn(r, true)), meta: buildMeta(page, pageSize, total) });
  })
);
