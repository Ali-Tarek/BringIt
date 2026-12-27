import "dotenv/config";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FAKE_WITHDRAWAL_DESTINATIONS } from "@bringit/shared";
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

async function creditWallet(accessToken: string, amountMinor: number) {
  const created = await request(app)
    .post("/wallet/topups")
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ amountMinor })
    .expect(201);
  const topup = await db.orm.public.topups
    .where({ id: created.body.topup.id })
    .first();
  const obj = sampleTransaction({
    amount_cents: amountMinor,
    id: Math.floor(Math.random() * 1_000_000_000),
    order: { id: 11, merchant_order_id: topup!.merchant_reference },
  });
  await request(app)
    .post(`/webhooks/paymob?hmac=${signTransactionHmac(obj, HMAC_SECRET)}`)
    .send({ obj, type: "TRANSACTION" })
    .expect(200);
}

type Party = { accessToken: string; userId: string };

let admin: Party;
let traveller: Party;
let unverified: Party;
let tight: Party;

describe("withdrawals", () => {
  beforeAll(async () => {
    admin = await registerUser("Withdraw Admin");
    await db.orm.public.users.where({ id: admin.userId }).updateFirst({ is_admin: true });
    traveller = await registerUser("Withdraw Traveller");
    unverified = await registerUser("Withdraw Unverified");
    tight = await registerUser("Withdraw Tight");
    await approve(traveller.userId, admin.userId);
    await approve(tight.userId, admin.userId);
  });

  afterAll(async () => {
    await db.close();
  });

  it("blocks unverified users from withdrawing", async () => {
    await creditWallet(unverified.accessToken, 5000);
    const response = await request(app)
      .post("/withdrawals")
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${unverified.accessToken}`)
      .send({
        method: "INSTAPAY",
        destination: FAKE_WITHDRAWAL_DESTINATIONS.INSTAPAY,
        amountMinor: 2000,
      });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: { code: "VERIFICATION_REQUIRED" } });
    expect(await availableBalanceMinor(unverified.userId)).toBe(5000);
  });

  it("rejects a real destination", async () => {
    await creditWallet(traveller.accessToken, 10_000);
    const response = await request(app)
      .post("/withdrawals")
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        method: "BANK",
        destination: "EG123REALACCOUNT",
        amountMinor: 2000,
      });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: "FAKE_DESTINATION_REQUIRED" } });
  });

  it("does not overdraw when two withdrawals run in parallel", async () => {
    await creditWallet(tight.accessToken, 5000);
    const [first, second] = await Promise.all([
      request(app)
        .post("/withdrawals")
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${tight.accessToken}`)
        .send({
          method: "MOBILE_WALLET",
          destination: FAKE_WITHDRAWAL_DESTINATIONS.MOBILE_WALLET,
          amountMinor: 4000,
        }),
      request(app)
        .post("/withdrawals")
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${tight.accessToken}`)
        .send({
          method: "MOBILE_WALLET",
          destination: FAKE_WITHDRAWAL_DESTINATIONS.MOBILE_WALLET,
          amountMinor: 4000,
        }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    const failed = first.status === 409 ? first : second;
    expect(failed.body).toEqual({ error: { code: "INSUFFICIENT_BALANCE" } });
    expect(await availableBalanceMinor(tight.userId)).toBe(1000);
  });

  it("lets admin mark paid or reject once", async () => {
    const before = await availableBalanceMinor(traveller.userId);
    const created = await request(app)
      .post("/withdrawals")
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        method: "INSTAPAY",
        destination: FAKE_WITHDRAWAL_DESTINATIONS.INSTAPAY,
        amountMinor: 3000,
      })
      .expect(201);
    expect(await availableBalanceMinor(traveller.userId)).toBe(before - 3000);

    const listed = await request(app)
      .get("/admin/withdrawals")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(
      listed.body.withdrawals.some(
        (row: { id: string }) => row.id === created.body.withdrawal.id,
      ),
    ).toBe(true);

    const paid = await request(app)
      .post(`/admin/withdrawals/${created.body.withdrawal.id}/paid`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(paid.body.withdrawal.status).toBe("PAID");

    const again = await request(app)
      .post(`/admin/withdrawals/${created.body.withdrawal.id}/reject`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: { code: "INVALID_WITHDRAWAL_STATE" } });
    expect(await availableBalanceMinor(traveller.userId)).toBe(before - 3000);

    const pending = await request(app)
      .post("/withdrawals")
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        method: "BANK",
        destination: FAKE_WITHDRAWAL_DESTINATIONS.BANK,
        amountMinor: 2000,
      })
      .expect(201);
    const afterRequest = await availableBalanceMinor(traveller.userId);

    const rejected = await request(app)
      .post(`/admin/withdrawals/${pending.body.withdrawal.id}/reject`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(rejected.body.withdrawal.status).toBe("REJECTED");
    expect(await availableBalanceMinor(traveller.userId)).toBe(afterRequest + 2000);
  });
});
