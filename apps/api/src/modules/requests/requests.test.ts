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
  const existing = await db.orm.public.countries.where({ code: "NZ" }).first();
  if (!existing) {
    await db.orm.public.countries.create({
      code: "NZ",
      name_en: "New Zealand",
      name_ar: "نيوزيلندا",
    });
  }
}

async function createOpenRequest(accessToken: string, title: string) {
  const created = await request(app)
    .post("/requests")
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      productUrl: "https://example.com/item",
      title,
      countryCode: "NZ",
      deadline: "2027-06-01",
      confirmedRules: true,
    })
    .expect(201);
  return created.body.request.id as string;
}

describe("GET /requests pagination", () => {
  afterAll(async () => {
    await db.close();
  });

  it("returns one page of open requests and rejects invalid paging", async () => {
    await ensureCountry();
    const admin = await registerUser("Requests Admin");
    await db.orm.public.users.where({ id: admin.userId }).updateFirst({ is_admin: true });
    const customer = await registerUser("Requests Customer");
    await approve(customer.userId, admin.userId);

    const firstId = await createOpenRequest(customer.accessToken, "NZ page one");
    const secondId = await createOpenRequest(customer.accessToken, "NZ page two");
    const thirdId = await createOpenRequest(customer.accessToken, "NZ page three");

    const pageOne = await request(app)
      .get("/requests")
      .query({ countryCode: "NZ", page: 1, pageSize: 2 })
      .expect(200);
    expect(pageOne.body.page).toBe(1);
    expect(pageOne.body.pageSize).toBe(2);
    expect(pageOne.body.requests).toHaveLength(2);
    expect(pageOne.body.requests.map((item: { id: string }) => item.id)).toEqual([
      thirdId,
      secondId,
    ]);
    expect(pageOne.body.total).toBeGreaterThanOrEqual(3);
    expect(pageOne.body.totalPages).toBeGreaterThanOrEqual(2);

    const pageTwo = await request(app)
      .get("/requests")
      .query({ countryCode: "NZ", page: 2, pageSize: 2 })
      .expect(200);
    expect(pageTwo.body.requests.map((item: { id: string }) => item.id)).toContain(
      firstId,
    );
    expect(
      pageTwo.body.requests.some(
        (item: { id: string }) => item.id === thirdId || item.id === secondId,
      ),
    ).toBe(false);

    const invalid = await request(app).get("/requests").query({ page: 0 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});
