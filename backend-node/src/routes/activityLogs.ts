import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { rolesRequired } from "../middleware/auth";
import { serializeActivityLog } from "../serializers";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";

export const activityLogsRouter = Router();

activityLogsRouter.get(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const where: Prisma.ActivityLogWhereInput = {};
    const userId = req.query.user_id ? Number(req.query.user_id) : undefined;
    if (userId) where.userId = userId;
    const action = req.query.action as string | undefined;
    if (action) where.action = action;

    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        include: { user: true },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.activityLog.count({ where }),
    ]);
    res.json({ items: items.map(serializeActivityLog), meta: buildMeta(page, pageSize, total) });
  })
);
