import type { NextFunction, Request, Response } from "express";
import { HttpError } from "./errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function createOriginCheck(allowedOrigins: string[]) {
  const allowed = new Set(allowedOrigins);

  return (req: Request, _res: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    if (req.path === "/webhooks/paymob") {
      next();
      return;
    }
    const origin = req.get("origin");
    if (!origin || !allowed.has(origin)) {
      next(new HttpError(403, "CSRF_REJECTED"));
      return;
    }
    next();
  };
}
