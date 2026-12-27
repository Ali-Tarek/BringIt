import type { NextFunction, Request, Response } from "express";
import type { ApiEnv } from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import { findUserById, type UserRecord } from "./auth.repository.js";
import { verifyAccessToken } from "./tokens.js";

export type AuthedRequest = Request & {
  user: UserRecord;
};

export function createRequireAuth(env: ApiEnv) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.get("authorization");
      const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
      if (!token) {
        throw new HttpError(401, "UNAUTHORIZED");
      }
      const payload = await verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      if (!payload) {
        throw new HttpError(401, "UNAUTHORIZED");
      }
      const user = await findUserById(payload.sub);
      if (!user) {
        throw new HttpError(401, "UNAUTHORIZED");
      }
      (req as AuthedRequest).user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function createOptionalAuth(env: ApiEnv) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.get("authorization");
      const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
      if (!token) {
        next();
        return;
      }
      const payload = await verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      if (!payload) {
        throw new HttpError(401, "UNAUTHORIZED");
      }
      const user = await findUserById(payload.sub);
      if (!user) {
        throw new HttpError(401, "UNAUTHORIZED");
      }
      (req as AuthedRequest).user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export type MaybeAuthedRequest = Request & {
  user?: UserRecord;
};

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const user = (req as AuthedRequest).user;
  if (!user?.is_admin) {
    next(new HttpError(403, "FORBIDDEN"));
    return;
  }
  next();
}
