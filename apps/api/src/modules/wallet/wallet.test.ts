import "dotenv/config";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadEnv } from "../../env.js";
import { db } from "../../prisma/db.js";
import { signTransactionHmac } from "../payments/hmac.js";
import { availableBalanceMinor } from "./ledger.js";

const env = { ...loadEnv(), PAYMENT_PROVIDER: "fake" as const };
const ORIGIN = env.WEB_ORIGIN;
const app = createApp({ env });
const HMAC_SECRET = env.PAYMOB_HMAC_SECRET!;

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

function sampleTransaction(overrides: Record<string, unknown> = {}) {
  return {
    amount_cents: 5000,
    created_at: "2026-12-27T12:00:00.000000",
    currency: "EGP",
    error_occured: false,
    has_parent_transaction: false,
    id: Math.floor(Math.random() * 1_000_000_000),
    integration_id: 1,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: {
      id: 99,
      merchant_order_id: "missing-reference",
    },
    owner: 1,
    pending: false,
    source_data: {
      pan: "2346",
      sub_type: "MasterCard",
      type: "card",
    },
    success: true,
    ...overrides,
  };
}

async function startPendingTopup(accessToken: string, amountMinor = 5000) {
  const created = await request(app)
    .post("/wallet/topups")
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ amountMinor })
    .expect(201);
  const topup = await db.orm.public.topups
    .where({ id: created.body.topup.id })
    .first();
  return { created, topup: topup! };
}

function postWebhook(obj: Record<string, unknown>, hmac?: string) {
  const signature = hmac ?? signTransactionHmac(obj, HMAC_SECRET);
  return request(app)
    .post(`/webhooks/paymob?hmac=${signature}`)
    .send({ obj, type: "TRANSACTION" });
}

describe("wallet webhooks", () => {
  afterAll(async () => {
    await db.close();
  });

  it("rejects a webhook with a bad signature", async () => {
    const user = await registerUser("Bad Hmac");
    const { topup } = await startPendingTopup(user.accessToken);
    const obj = sampleTransaction({
      order: { id: 99, merchant_order_id: topup.merchant_reference },
    });

    const response = await postWebhook(obj, "00".repeat(64));
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "INVALID_HMAC" } });
    expect(await availableBalanceMinor(user.userId)).toBe(0);
  });

  it("credits a successful payment once", async () => {
    const user = await registerUser("Paid Once");
    const { topup } = await startPendingTopup(user.accessToken);
    const obj = sampleTransaction({
      id: Math.floor(Math.random() * 1_000_000_000),
      order: { id: 11, merchant_order_id: topup.merchant_reference },
    });

    await postWebhook(obj).expect(200);
    await postWebhook(obj).expect(200);

    expect(await availableBalanceMinor(user.userId)).toBe(5000);
    const paid = await db.orm.public.topups.where({ id: topup.id }).first();
    expect(paid?.status).toBe("PAID");
    const credits = await db.orm.public.ledger_transactions
      .where({ type: "TOPUP", topup_id: topup.id })
      .all();
    expect(credits).toHaveLength(1);
  });

  it("does not credit a wrong amount", async () => {
    const user = await registerUser("Wrong Amount");
    const { topup } = await startPendingTopup(user.accessToken);
    const obj = sampleTransaction({
      amount_cents: 100,
      order: { id: 12, merchant_order_id: topup.merchant_reference },
    });

    await postWebhook(obj).expect(200);
    expect(await availableBalanceMinor(user.userId)).toBe(0);
    const row = await db.orm.public.topups.where({ id: topup.id }).first();
    expect(row?.status).toBe("PENDING");
  });

  it("marks a failed payment without crediting", async () => {
    const user = await registerUser("Failed Pay");
    const { topup } = await startPendingTopup(user.accessToken);
    const obj = sampleTransaction({
      success: false,
      error_occured: true,
      order: { id: 13, merchant_order_id: topup.merchant_reference },
    });

    await postWebhook(obj).expect(200);
    expect(await availableBalanceMinor(user.userId)).toBe(0);
    const row = await db.orm.public.topups.where({ id: topup.id }).first();
    expect(row?.status).toBe("FAILED");
  });
});
