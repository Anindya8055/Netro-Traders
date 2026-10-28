import rateLimit from "express-rate-limit";
import { config } from "../config";

export const defaultLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.rateLimitDefaultPerMinute,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please slow down" },
  skip: () => config.isTesting,
});

export const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.rateLimitLoginPerMinute,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please slow down" },
  skip: () => config.isTesting,
});
