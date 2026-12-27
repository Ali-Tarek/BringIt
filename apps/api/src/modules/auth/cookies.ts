import type { CookieOptions, Response } from "express";
import type { ApiEnv } from "@bringit/shared";
import { REFRESH_COOKIE_NAME } from "./tokens.js";

export function refreshCookieOptions(env: ApiEnv): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: env.REFRESH_TOKEN_TTL_SECONDS * 1000,
  };
}

export function setRefreshCookie(
  res: Response,
  token: string,
  env: ApiEnv,
): void {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions(env));
}

export function clearRefreshCookie(res: Response, env: ApiEnv): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}
