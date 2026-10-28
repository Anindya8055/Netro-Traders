import type { Request } from "express";
import { prisma } from "../prisma";
import { currentUser } from "../middleware/auth";

export async function logActivity(
  req: Request,
  action: string,
  entityType: string | null = null,
  entityId: number | null = null,
  details: string | null = null
): Promise<void> {
  const user = await currentUser(req);
  const forwardedFor = req.headers["x-forwarded-for"];
  const ipAddress = (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor) || req.socket.remoteAddress || null;
  await prisma.activityLog.create({
    data: {
      userId: user ? user.id : null,
      action,
      entityType,
      entityId,
      details,
      ipAddress,
    },
  });
}
