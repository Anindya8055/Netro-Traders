import { Router } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../prisma";
import { generateCsrfToken, issueFreshCsrfToken } from "../middleware/csrf";
import { currentUser, loginRequired } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeUser } from "../serializers";
import { loginLimiter } from "../middleware/rateLimit";
import { wrapAsync } from "../utils/wrapAsync";

export const authRouter = Router();

authRouter.get("/csrf-token", (req, res) => {
  res.json({ csrf_token: generateCsrfToken(req) });
});

authRouter.post(
  "/login",
  loginLimiter,
  wrapAsync(async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: "Account is deactivated" });
    }

    // Regenerate the session (equivalent to Flask's session.clear() + new
    // session id) so a previous, unauthenticated session can't be reused.
    await new Promise<void>((resolve, reject) => {
      req.session.regenerate((err) => (err ? reject(err) : resolve()));
    });
    req.session.userId = user.id;
    const newCsrfToken = issueFreshCsrfToken(req);

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    req._currentUser = { ...user, lastLoginAt: new Date() };
    await logActivity(req, "login", "user", user.id);

    res.json({ user: serializeUser({ ...user, lastLoginAt: new Date() }), csrf_token: newCsrfToken });
  })
);

authRouter.post(
  "/logout",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const user = await currentUser(req);
    if (user) {
      await logActivity(req, "logout", "user", user.id);
    }
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((err) => (err ? reject(err) : resolve()));
    });
    res.clearCookie("ims_session");
    res.json({ message: "Logged out" });
  })
);

authRouter.get(
  "/me",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const user = await currentUser(req);
    res.json({ user: serializeUser(user!) });
  })
);

authRouter.put(
  "/profile",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const user = await currentUser(req);
    const data = req.body || {};
    const update: { fullName?: string; passwordHash?: string } = {};

    if ("full_name" in data) {
      const fullName = String(data.full_name || "").trim();
      if (!fullName) {
        return res.status(400).json({ error: "Full name is required" });
      }
      update.fullName = fullName;
    }

    if (data.password) {
      if (String(data.password).length < 8) {
        return res.status(400).json({ error: "New password must be at least 8 characters" });
      }
      if (!data.current_password || !(await bcrypt.compare(data.current_password, user!.passwordHash))) {
        return res.status(400).json({ error: "Current password is incorrect" });
      }
      update.passwordHash = await bcrypt.hash(data.password, 10);
    }

    const updated = await prisma.user.update({ where: { id: user!.id }, data: update });
    await logActivity(req, "update_profile", "user", user!.id);
    res.json({ user: serializeUser(updated) });
  })
);
