import { Router } from "express";
import bcrypt from "bcryptjs";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "../prisma";
import { rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeUser } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { roleFromApi, isValidRole } from "../utils/enums";

export const usersRouter = Router();

usersRouter.get(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.user.findMany({ orderBy: { fullName: "asc" }, skip, take }),
      prisma.user.count(),
    ]);
    res.json({ items: items.map(serializeUser), meta: buildMeta(page, pageSize, total) });
  })
);

usersRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const fullName = String(data.full_name || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");

    if (!fullName || !email || password.length < 8) {
      return res.status(400).json({ error: "Full name, email and a password of at least 8 characters are required" });
    }

    const roleStr = String(data.role || "manager");
    if (!isValidRole(roleStr)) {
      return res.status(400).json({ error: "Invalid role" });
    }
    const role = roleFromApi(roleStr);

    const passwordHash = await bcrypt.hash(password, 10);
    try {
      const user = await prisma.user.create({
        data: { fullName, email, role, passwordHash },
      });
      await logActivity(req, "create_user", "user", user.id, email);
      res.status(201).json({ item: serializeUser(user) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "A user with this email already exists" });
      }
      throw err;
    }
  })
);

usersRouter.put(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const data = req.body || {};
    const update: Prisma.UserUpdateInput = {};

    if ("full_name" in data) update.fullName = String(data.full_name || "").trim();

    if ("role" in data) {
      if (!isValidRole(String(data.role))) {
        return res.status(400).json({ error: "Invalid role" });
      }
      update.role = roleFromApi(String(data.role));
    }

    if ("is_active" in data) {
      const requester = (await currentUser(req))!;
      if (requester.id === id && !data.is_active) {
        return res.status(400).json({ error: "You cannot deactivate your own account" });
      }
      update.isActive = Boolean(data.is_active);
    }

    if (data.password) {
      if (String(data.password).length < 8) {
        return res.status(400).json({ error: "Password must be at least 8 characters" });
      }
      update.passwordHash = await bcrypt.hash(String(data.password), 10);
    }

    const user = await prisma.user.update({ where: { id }, data: update });
    await logActivity(req, "update_user", "user", user.id, user.email);
    res.json({ item: serializeUser(user) });
  })
);

usersRouter.delete(
  "/:id",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return notFound(res);

    const requester = (await currentUser(req))!;
    if (requester.id === id) {
      return res.status(400).json({ error: "You cannot delete your own account" });
    }

    const user = await prisma.user.update({ where: { id }, data: { isActive: false } });
    await logActivity(req, "delete_user", "user", user.id, user.email);
    res.json({ message: "User deactivated" });
  })
);
