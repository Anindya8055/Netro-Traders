import type { Response } from "express";

/** Mirrors Flask's abort(404) → the registered 404 error handler shape. */
export function notFound(res: Response) {
  return res.status(404).json({ error: "Resource not found" });
}
