import { Router, type Request, type Response, type NextFunction } from "express";
import {
  googleBodySchema,
  loginBodySchema,
  registerBodySchema,
  updateMeBodySchema,
  type ApiEnv,
} from "@bringit/shared";
import type { ZodType } from "zod";
import { HttpError } from "../../http/errors.js";
import { createRateLimiter } from "../../http/rate-limit.js";
import type { GoogleTokenVerifier } from "./auth.google.js";
import {
  createRequireAuth,
  requireAdmin,
  type AuthedRequest,
} from "./auth.middleware.js";
import {
  getMe,
  linkGoogle,
  login,
  logout,
  refreshSession,
  register,
  signInWithGoogle,
  updateMe,
  type IssuedSession,
} from "./auth.service.js";
import { clearRefreshCookie, setRefreshCookie } from "./cookies.js";
import { REFRESH_COOKIE_NAME } from "./tokens.js";

function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", parsed.error.flatten());
  }
  return parsed.data;
}

function sendSession(
  res: Response,
  session: IssuedSession,
  env: ApiEnv,
  status = 200,
) {
  setRefreshCookie(res, session.refreshToken, env);
  res.status(status).json({
    accessToken: session.accessToken,
    user: session.user,
  });
}

export function createAuthRouter(
  env: ApiEnv,
  verifyGoogleIdToken: GoogleTokenVerifier,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);
  const authLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
  });

  router.post(
    "/auth/register",
    authLimit,
    asyncHandler(async (req, res) => {
      const body = parseBody(registerBodySchema, req.body);
      const session = await register(body, env);
      sendSession(res, session, env, 201);
    }),
  );

  router.post(
    "/auth/login",
    authLimit,
    asyncHandler(async (req, res) => {
      const body = parseBody(loginBodySchema, req.body);
      const session = await login(body, env);
      sendSession(res, session, env);
    }),
  );

  router.post(
    "/auth/refresh",
    authLimit,
    asyncHandler(async (req, res) => {
      const cookie = req.cookies[REFRESH_COOKIE_NAME];
      const token = typeof cookie === "string" ? cookie : undefined;
      const session = await refreshSession(token, env);
      sendSession(res, session, env);
    }),
  );

  router.post(
    "/auth/logout",
    asyncHandler(async (req, res) => {
      const cookie = req.cookies[REFRESH_COOKIE_NAME];
      const token = typeof cookie === "string" ? cookie : undefined;
      await logout(token);
      clearRefreshCookie(res, env);
      res.status(204).end();
    }),
  );

  router.post(
    "/auth/google",
    authLimit,
    asyncHandler(async (req, res) => {
      const body = parseBody(googleBodySchema, req.body);
      const session = await signInWithGoogle(body, env, verifyGoogleIdToken);
      sendSession(res, session, env);
    }),
  );

  router.post(
    "/auth/google/link",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = parseBody(googleBodySchema, req.body);
      const user = await linkGoogle(
        (req as AuthedRequest).user,
        body,
        verifyGoogleIdToken,
      );
      res.json({ user });
    }),
  );

  router.get(
    "/auth/me",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ user: await getMe((req as AuthedRequest).user) });
    }),
  );

  router.patch(
    "/auth/me",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = parseBody(updateMeBodySchema, req.body);
      res.json({
        user: await updateMe((req as AuthedRequest).user, body.preferredLocale),
      });
    }),
  );

  router.get(
    "/admin/me",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json({ user: await getMe((req as AuthedRequest).user) });
    }),
  );

  return router;
}
