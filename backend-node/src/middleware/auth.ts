import type { Request, Response, NextFunction } from "express";
import { prisma } from "../prisma";
import type { User, Role } from "@prisma/client";

// Cached on the request object for the lifetime of a single request,
// mirroring Flask's `g._current_user` pattern.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      _currentUser?: User | null;
    }
  }
}

export async function currentUser(req: Request): Promise<User | null> {
  if (!req.session.userId) return null;
  if (req._currentUser !== undefined) return req._currentUser;
  const user = await prisma.user.findUnique({ where: { id: req.session.userId } });
  req._currentUser = user;
  return user;
}

export function loginRequired() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = await currentUser(req);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: "Authentication required" });
    }
    return next();
  };
}

export function rolesRequired(...roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = await currentUser(req);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (!roles.includes(user.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    return next();
  };
}
