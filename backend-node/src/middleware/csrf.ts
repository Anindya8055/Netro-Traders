import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import { API_PREFIX } from "../config";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Routes that don't require a CSRF token, matching @csrf.exempt in the
// Flask version: fetching the token itself, and login (no session/token to
// check against yet at that point).
const EXEMPT_PATHS = new Set([`${API_PREFIX}/auth/csrf-token`, `${API_PREFIX}/auth/login`]);

export function generateCsrfToken(req: Request): string {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  return req.session.csrfToken;
}

export function issueFreshCsrfToken(req: Request): string {
  req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  return req.session.csrfToken;
}

export function csrfProtect(req: Request, res: Response, next: NextFunction) {
  if (!MUTATING_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) {
    return next();
  }
  const header = req.headers["x-csrf-token"];
  const expected = req.session.csrfToken;
  if (!expected) {
    return res.status(400).json({ error: "CSRF session token is missing" });
  }
  if (!header || header !== expected) {
    return res.status(400).json({ error: "CSRF token is invalid or expired" });
  }
  return next();
}
