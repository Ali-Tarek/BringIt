import "dotenv/config";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { loadEnv } from "../../env.js";
import { db } from "../../prisma/db.js";
import type { GoogleTokenVerifier } from "./auth.google.js";
import { REFRESH_COOKIE_NAME } from "./tokens.js";

const env = loadEnv();
const ORIGIN = env.WEB_ORIGIN;

function uniqueEmail(prefix: string): string {
  return `${prefix}.${crypto.randomUUID()}@bringit.test`;
}

function cookieValue(
  setCookie: string | string[] | undefined,
  name: string,
): string {
  const headers = Array.isArray(setCookie)
    ? setCookie
    : setCookie
      ? [setCookie]
      : [];
  const header = headers.find((entry) => entry.startsWith(`${name}=`));
  if (!header) {
    throw new Error(`missing cookie ${name}`);
  }
  return header.split(";")[0]!.slice(name.length + 1);
}

describe("auth", () => {
  const verifyGoogleIdToken = vi.fn<GoogleTokenVerifier>();
  const app = createApp({ env, verifyGoogleIdToken });

  beforeEach(() => {
    verifyGoogleIdToken.mockReset();
  });

  afterAll(async () => {
    await db.close();
  });

  it("rejects a wrong password", async () => {
    const email = uniqueEmail("wrong-password");
    await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({
        name: "Wrong Password",
        email,
        password: "correct-horse",
      })
      .expect(201);

    const response = await request(app)
      .post("/auth/login")
      .set("Origin", ORIGIN)
      .send({ email, password: "not-the-password" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "INVALID_CREDENTIALS" } });
  });

  it("rejects a reused refresh token and revokes the session", async () => {
    const email = uniqueEmail("refresh-reuse");
    const registered = await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({
        name: "Refresh Reuse",
        email,
        password: "correct-horse",
      })
      .expect(201);

    const firstRefresh = cookieValue(
      registered.headers["set-cookie"],
      REFRESH_COOKIE_NAME,
    );

    const rotated = await request(app)
      .post("/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", `${REFRESH_COOKIE_NAME}=${firstRefresh}`)
      .expect(200);

    const secondRefresh = cookieValue(
      rotated.headers["set-cookie"],
      REFRESH_COOKIE_NAME,
    );
    expect(secondRefresh).not.toBe(firstRefresh);

    const reused = await request(app)
      .post("/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", `${REFRESH_COOKIE_NAME}=${firstRefresh}`);

    expect(reused.status).toBe(401);
    expect(reused.body).toEqual({ error: { code: "REFRESH_TOKEN_REUSED" } });

    const afterReuse = await request(app)
      .post("/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", `${REFRESH_COOKIE_NAME}=${secondRefresh}`);

    expect(afterReuse.status).toBe(401);
  });

  it("rejects a bad Google token", async () => {
    verifyGoogleIdToken.mockRejectedValue(new Error("bad token"));

    const response = await request(app)
      .post("/auth/google")
      .set("Origin", ORIGIN)
      .send({ idToken: "not-a-real-google-token" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "INVALID_GOOGLE_TOKEN" } });
  });

  it("asks a password account to log in before linking Google", async () => {
    const email = uniqueEmail("google-password");
    await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({
        name: "Password Account",
        email,
        password: "correct-horse",
      })
      .expect(201);

    verifyGoogleIdToken.mockResolvedValue({
      sub: `google-${crypto.randomUUID()}`,
      email,
      emailVerified: true,
      name: "Password Account",
    });

    const response = await request(app)
      .post("/auth/google")
      .set("Origin", ORIGIN)
      .send({ idToken: "google-id-token" });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: { code: "GOOGLE_LINK_REQUIRED" } });
  });

  it("forbids a non-admin from the admin session route", async () => {
    const email = uniqueEmail("role-check");
    const registered = await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({
        name: "Role Check",
        email,
        password: "correct-horse",
      })
      .expect(201);

    const response = await request(app)
      .get("/admin/me")
      .set("Authorization", `Bearer ${registered.body.accessToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: { code: "FORBIDDEN" } });
  });
});
