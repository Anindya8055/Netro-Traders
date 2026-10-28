import type { Request, Response, NextFunction, RequestHandler } from "express";

/** Express doesn't forward rejected promises to the error handler by
 * default; wrap every async route handler so thrown errors reach it. */
export function wrapAsync(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
