import "dotenv/config";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadEnv } from "../../env.js";
import { db } from "../../prisma/db.js";

const env = loadEnv();
const ORIGIN = env.WEB_ORIGIN;
const app = createApp({ env: { ...env, PAYMENT_PROVIDER: "fake" } });

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomUUID()}@bringit.test`;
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
    accessToken: registered.body.accessToken as string,
    userId: registered.body.user.id as string,
  };
}

async function approve(userId: string, adminId: string) {
  const now = new Date();
  await db.orm.public.id_verifications.create({
    user_id: userId,
    status: "APPROVED",
    consented_at: now,
    reviewed_at: now,
    reviewed_by: adminId,
  });
}

async function ensureCountry() {
  const existing = await db.orm.public.countries.where({ code: "US" }).first();
  if (!existing) {
    await db.orm.public.countries.create({
      code: "US",
      name_en: "United States",
      name_ar: "الولايات المتحدة",
    });
  }
}

describe("chat", () => {
  afterAll(async () => {
    await db.close();
  });

  it("blocks an outsider from reading a conversation", async () => {
    await ensureCountry();
    const admin = await registerUser("Chat Admin");
    await db.orm.public.users.where({ id: admin.userId }).updateFirst({ is_admin: true });
    const customer = await registerUser("Chat Customer");
    const traveller = await registerUser("Chat Traveller");
    const outsider = await registerUser("Chat Outsider");
    await approve(customer.userId, admin.userId);
    await approve(traveller.userId, admin.userId);
    await approve(outsider.userId, admin.userId);

    const created = await request(app)
      .post("/requests")
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${customer.accessToken}`)
      .send({
        productUrl: "https://example.com/item",
        title: "Chat item",
        countryCode: "US",
        deadline: "2027-06-01",
        confirmedRules: true,
      })
      .expect(201);

    const conversation = await request(app)
      .post(`/requests/${created.body.request.id}/conversations`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .expect(201);

    await request(app)
      .post(`/conversations/${conversation.body.conversation.id}/messages`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({ body: "Hello" })
      .expect(201);

    const blocked = await request(app)
      .get(`/conversations/${conversation.body.conversation.id}/messages`)
      .set("Authorization", `Bearer ${outsider.accessToken}`);

    expect(blocked.status).toBe(403);
    expect(blocked.body).toEqual({ error: { code: "FORBIDDEN" } });
  });
});
