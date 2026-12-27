import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../../http/errors.js";
import type { AuthedRequest } from "../auth/auth.middleware.js";
import { findApprovedVerification } from "./verification.repository.js";

export async function requireVerified(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    const user = (req as AuthedRequest).user;
    if (!user) {
      throw new HttpError(401, "UNAUTHORIZED");
    }
    const approved = await findApprovedVerification(user.id);
    if (!approved) {
      throw new HttpError(403, "VERIFICATION_REQUIRED");
    }
    next();
  } catch (error) {
    next(error);
  }
}
