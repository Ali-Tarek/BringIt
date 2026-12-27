import "dotenv/config";
import { randomUUID } from "node:crypto";
import request from "supertest";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadEnv } from "../../env.js";
import { db } from "../../prisma/db.js";

const env = loadEnv();
const ORIGIN = env.WEB_ORIGIN;
const app = createApp({ env });

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomUUID()}@bringit.test`;
}

async function sampleImage(): Promise<Buffer> {
  return sharp({
    create: {
      width: 32,
      height: 32,
      channels: 3,
      background: { r: 180, g: 180, b: 180 },
    },
  })
    .jpeg()
    .toBuffer();
}

async function registerUser(name: string) {
  const email = uniqueEmail(name.toLowerCase().replace(/\s+/g, "-"));
  const registered = await request(app)
    .post("/auth/register")
    .set("Origin", ORIGIN)
    .send({
      name,
      email,
      password: "correct-horse",
    })
    .expect(201);
  return {
    email,
    accessToken: registered.body.accessToken as string,
    userId: registered.body.user.id as string,
  };
}

async function submitVerification(accessToken: string) {
  const image = await sampleImage();
  return request(app)
    .post("/verifications/me")
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${accessToken}`)
    .field("consented", "true")
    .attach("idFront", image, { filename: "front.jpg", contentType: "image/jpeg" })
    .attach("idBack", image, { filename: "back.jpg", contentType: "image/jpeg" })
    .attach("selfie", image, { filename: "selfie.jpg", contentType: "image/jpeg" });
}

describe("verification", () => {
  afterAll(async () => {
    await db.close();
  });

  it("blocks unverified users from posting a request", async () => {
    const user = await registerUser("Unverified Poster");
    const response = await request(app)
      .post("/requests")
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        productUrl: "https://example.com/item",
        title: "Sample item",
        countryCode: "US",
        deadline: "2027-03-15",
        confirmedRules: true,
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: { code: "VERIFICATION_REQUIRED" } });
  });

  it("returns 403 when a non-admin requests ID images", async () => {
    const user = await registerUser("Image Viewer");
    const submitted = await submitVerification(user.accessToken);
    expect(submitted.status).toBe(201);

    const me = await request(app)
      .get("/verifications/me")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .expect(200);

    const pending = await db.orm.public.id_verifications
      .where({ user_id: user.userId, status: "PENDING" })
      .first();
    expect(pending).not.toBeNull();
    expect(me.body.verification.status).toBe("PENDING");

    const response = await request(app)
      .get(`/admin/verifications/${pending!.id}/files/id_front`)
      .set("Authorization", `Bearer ${user.accessToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: { code: "FORBIDDEN" } });
  });

  it("refuses a second pending submission", async () => {
    const user = await registerUser("Second Pending");
    const first = await submitVerification(user.accessToken);
    expect(first.status).toBe(201);

    const second = await submitVerification(user.accessToken);
    expect(second.status).toBe(409);
    expect(second.body).toEqual({ error: { code: "VERIFICATION_PENDING" } });
  });
});
