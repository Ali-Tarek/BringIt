import "dotenv/config";
import { randomUUID } from "node:crypto";
import request from "supertest";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { loadEnv } from "../../env.js";
import { db } from "../../prisma/db.js";
import { signTransactionHmac } from "../payments/hmac.js";
import { availableBalanceMinor } from "../wallet/ledger.js";
import { decryptDeliveryCode } from "./code.js";

const env = { ...loadEnv(), PAYMENT_PROVIDER: "fake" as const };
const ORIGIN = env.WEB_ORIGIN;
const app = createApp({ env });
const HMAC_SECRET = env.PAYMOB_HMAC_SECRET!;

function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomUUID()}@bringit.test`;
}

async function sampleImage(): Promise<Buffer> {
  return sharp({
    create: {
      width: 24,
      height: 24,
      channels: 3,
      background: { r: 20, g: 120, b: 200 },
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

async function createRequest(accessToken: string, title: string) {
  const created = await request(app)
    .post("/requests")
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      productUrl: "https://example.com/item",
      title,
      countryCode: "US",
      deadline: "2027-06-01",
      confirmedRules: true,
    })
    .expect(201);
  return created.body.request.id as string;
}

async function startChat(travellerToken: string, requestId: string) {
  const conversation = await request(app)
    .post(`/requests/${requestId}/conversations`)
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${travellerToken}`)
    .expect(201);
  return conversation.body.conversation.id as string;
}

async function propose(
  travellerToken: string,
  conversationId: string,
  itemPriceMinor = 2000,
  feeMinor = 500,
) {
  const created = await request(app)
    .post(`/conversations/${conversationId}/deals`)
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${travellerToken}`)
    .send({
      itemPriceMinor,
      feeMinor,
      deliveryDate: "2027-05-01",
    })
    .expect(201);
  return created.body.deal.id as string;
}

type Party = { accessToken: string; userId: string };

let admin: Party;
let customer: Party;
let traveller: Party;
let outsider: Party;
let secondTraveller: Party;
let poorCustomer: Party;
let tightCustomer: Party;

async function setupParties() {
  return { admin, customer, traveller, outsider };
}

async function fundedOrder(itemPriceMinor = 2000, feeMinor = 500) {
  const parties = await setupParties();
  await creditWallet(parties.customer.accessToken, 50_000);
  const requestId = await createRequest(parties.customer.accessToken, "Funded item");
  const conversationId = await startChat(parties.traveller.accessToken, requestId);
  const dealId = await propose(
    parties.traveller.accessToken,
    conversationId,
    itemPriceMinor,
    feeMinor,
  );
  const accepted = await request(app)
    .post(`/deals/${dealId}/accept`)
    .set("Origin", ORIGIN)
    .set("Authorization", `Bearer ${parties.customer.accessToken}`)
    .expect(201);
  return {
    ...parties,
    requestId,
    conversationId,
    dealId,
    orderId: accepted.body.order.id as string,
    totalMinor: itemPriceMinor + feeMinor,
  };
}

describe("orders and deals", () => {
  beforeAll(async () => {
    await ensureCountry();
    admin = await registerUser("Order Admin");
    await db.orm.public.users.where({ id: admin.userId }).updateFirst({ is_admin: true });
    customer = await registerUser("Order Customer");
    traveller = await registerUser("Order Traveller");
    outsider = await registerUser("Order Outsider");
    secondTraveller = await registerUser("Second Traveller");
    poorCustomer = await registerUser("Poor Customer");
    tightCustomer = await registerUser("Tight Customer");
    await approve(customer.userId, admin.userId);
    await approve(traveller.userId, admin.userId);
    await approve(outsider.userId, admin.userId);
    await approve(secondTraveller.userId, admin.userId);
    await approve(poorCustomer.userId, admin.userId);
    await approve(tightCustomer.userId, admin.userId);
  });

  afterAll(async () => {
    await db.close();
  });

  it("returns 409 INSUFFICIENT_BALANCE when the wallet cannot cover the deal", async () => {
    const parties = await setupParties();
    await creditWallet(poorCustomer.accessToken, 5000);
    const requestId = await createRequest(poorCustomer.accessToken, "Too expensive");
    const conversationId = await startChat(parties.traveller.accessToken, requestId);
    const dealId = await propose(parties.traveller.accessToken, conversationId, 6000, 0);

    const response = await request(app)
      .post(`/deals/${dealId}/accept`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${poorCustomer.accessToken}`);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: { code: "INSUFFICIENT_BALANCE" } });
    expect(await availableBalanceMinor(poorCustomer.userId)).toBe(5000);
  });

  it("lets only one of two parallel accepts create an order", async () => {
    const parties = await setupParties();
    const before = await availableBalanceMinor(parties.customer.userId);
    await creditWallet(parties.customer.accessToken, 50_000);
    const requestId = await createRequest(parties.customer.accessToken, "Race item");
    const firstConversation = await startChat(parties.traveller.accessToken, requestId);
    const secondConversation = await startChat(secondTraveller.accessToken, requestId);
    const firstDeal = await propose(parties.traveller.accessToken, firstConversation);
    const secondDeal = await propose(secondTraveller.accessToken, secondConversation);

    const [first, second] = await Promise.all([
      request(app)
        .post(`/deals/${firstDeal}/accept`)
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${parties.customer.accessToken}`),
      request(app)
        .post(`/deals/${secondDeal}/accept`)
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${parties.customer.accessToken}`),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    const orders = await db.orm.public.orders.all();
    const requestOrders = [];
    for (const order of orders) {
      const deal = await db.orm.public.deals.where({ id: order.deal_id }).first();
      const conversation = deal
        ? await db.orm.public.conversations.where({ id: deal.conversation_id }).first()
        : null;
      if (conversation?.request_id === requestId) {
        requestOrders.push(order);
      }
    }
    expect(requestOrders).toHaveLength(1);
    expect(await availableBalanceMinor(parties.customer.userId)).toBe(before + 47_500);
  });

  it("does not overdraw the wallet when two deals are accepted in parallel", async () => {
    const parties = await setupParties();
    await creditWallet(tightCustomer.accessToken, 5000);
    const firstRequest = await createRequest(tightCustomer.accessToken, "First hold");
    const secondRequest = await createRequest(tightCustomer.accessToken, "Second hold");
    const firstConversation = await startChat(parties.traveller.accessToken, firstRequest);
    const secondConversation = await startChat(parties.traveller.accessToken, secondRequest);
    const firstDeal = await propose(parties.traveller.accessToken, firstConversation, 4000, 0);
    const secondDeal = await propose(parties.traveller.accessToken, secondConversation, 4000, 0);

    const [first, second] = await Promise.all([
      request(app)
        .post(`/deals/${firstDeal}/accept`)
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${tightCustomer.accessToken}`),
      request(app)
        .post(`/deals/${secondDeal}/accept`)
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${tightCustomer.accessToken}`),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    const failed = first.status === 409 ? first : second;
    expect(failed.body).toEqual({ error: { code: "INSUFFICIENT_BALANCE" } });
    expect(await availableBalanceMinor(tightCustomer.userId)).toBe(1000);
  });

  it("rejects forbidden transitions with 409", async () => {
    const setup = await fundedOrder();
    const shipTooSoon = await request(app)
      .post(`/orders/${setup.orderId}/ship`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`);
    expect(shipTooSoon.status).toBe(409);
    expect(shipTooSoon.body).toEqual({ error: { code: "INVALID_ORDER_STATE" } });

    const receipt = await sampleImage();
    await request(app)
      .post(`/orders/${setup.orderId}/purchase`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .attach("receipt", receipt, { filename: "receipt.jpg", contentType: "image/jpeg" })
      .expect(200);

    const cancelAfterPurchase = await request(app)
      .post(`/orders/${setup.orderId}/cancel`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`);
    expect(cancelAfterPurchase.status).toBe(409);
    expect(cancelAfterPurchase.body).toEqual({ error: { code: "INVALID_ORDER_STATE" } });
  });

  it("requires a receipt image to mark an order purchased", async () => {
    const setup = await fundedOrder();
    const missing = await request(app)
      .post(`/orders/${setup.orderId}/purchase`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`);
    expect(missing.status).toBe(400);
    expect(missing.body).toEqual({ error: { code: "RECEIPT_REQUIRED" } });
  });

  it("blocks an outsider from opening the receipt", async () => {
    const setup = await fundedOrder();
    const receipt = await sampleImage();
    await request(app)
      .post(`/orders/${setup.orderId}/purchase`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .attach("receipt", receipt, { filename: "receipt.jpg", contentType: "image/jpeg" })
      .expect(200);

    const blocked = await request(app)
      .get(`/orders/${setup.orderId}/receipt`)
      .set("Authorization", `Bearer ${setup.outsider.accessToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body).toEqual({ error: { code: "FORBIDDEN" } });

    const blockedFile = await request(app)
      .get(`/orders/${setup.orderId}/receipt/file`)
      .set("Authorization", `Bearer ${setup.outsider.accessToken}`);
    expect(blockedFile.status).toBe(403);

    const allowed = await request(app)
      .get(`/orders/${setup.orderId}/receipt`)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`)
      .expect(200);
    expect(typeof allowed.body.url).toBe("string");
  });

  it("shows the delivery code only to the customer in transit and releases once", async () => {
    const setup = await fundedOrder();
    const receipt = await sampleImage();
    await request(app)
      .post(`/orders/${setup.orderId}/purchase`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .attach("receipt", receipt, { filename: "receipt.jpg", contentType: "image/jpeg" })
      .expect(200);
    await request(app)
      .post(`/orders/${setup.orderId}/ship`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .expect(200);

    const customerView = await request(app)
      .get(`/orders/${setup.orderId}`)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`)
      .expect(200);
    const travellerView = await request(app)
      .get(`/orders/${setup.orderId}`)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .expect(200);
    expect(customerView.body.order.deliveryCode).toMatch(/^\d{6}$/);
    expect(travellerView.body.order.deliveryCode).toBeNull();

    const stored = await db.orm.public.orders.where({ id: setup.orderId }).first();
    expect(stored?.delivery_code_encrypted).not.toBe(customerView.body.order.deliveryCode);
    expect(
      decryptDeliveryCode(stored!.delivery_code_encrypted, env.FILE_ENCRYPTION_KEY),
    ).toBe(customerView.body.order.deliveryCode);

    const travellerBefore = await availableBalanceMinor(setup.traveller.userId);
    const released = await request(app)
      .post(`/orders/${setup.orderId}/release`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .send({ code: customerView.body.order.deliveryCode })
      .expect(200);
    expect(released.body.order.status).toBe("COMPLETED");

    const second = await request(app)
      .post(`/orders/${setup.orderId}/release`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .send({ code: customerView.body.order.deliveryCode });
    expect(second.status).toBe(409);

    const releases = await db.orm.public.ledger_transactions
      .where({ type: "RELEASE", order_id: setup.orderId })
      .all();
    expect(releases).toHaveLength(1);
    expect(await availableBalanceMinor(setup.traveller.userId)).toBe(
      travellerBefore + setup.totalMinor,
    );
  });

  it("locks the delivery code after 5 wrong tries", async () => {
    const setup = await fundedOrder();
    const receipt = await sampleImage();
    await request(app)
      .post(`/orders/${setup.orderId}/purchase`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .attach("receipt", receipt, { filename: "receipt.jpg", contentType: "image/jpeg" })
      .expect(200);
    await request(app)
      .post(`/orders/${setup.orderId}/ship`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .expect(200);

    const customerView = await request(app)
      .get(`/orders/${setup.orderId}`)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`)
      .expect(200);
    const correct = customerView.body.order.deliveryCode as string;
    const wrong = correct === "000000" ? "000001" : "000000";

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await request(app)
        .post(`/orders/${setup.orderId}/release`)
        .set("Origin", ORIGIN)
        .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
        .send({ code: wrong });
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: { code: "INVALID_DELIVERY_CODE" } });
    }

    const fifth = await request(app)
      .post(`/orders/${setup.orderId}/release`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .send({ code: wrong });
    expect(fifth.status).toBe(409);
    expect(fifth.body).toEqual({ error: { code: "DELIVERY_CODE_LOCKED" } });

    const locked = await request(app)
      .post(`/orders/${setup.orderId}/release`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .send({ code: correct });
    expect(locked.status).toBe(409);
    expect(locked.body).toEqual({ error: { code: "DELIVERY_CODE_LOCKED" } });
  });

  it("cancels a FUNDED order and refunds the customer once", async () => {
    const setup = await fundedOrder();
    const before = await availableBalanceMinor(setup.customer.userId);

    const cancelled = await request(app)
      .post(`/orders/${setup.orderId}/cancel`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`)
      .expect(200);
    expect(cancelled.body.order.status).toBe("REFUNDED");
    expect(await availableBalanceMinor(setup.customer.userId)).toBe(
      before + setup.totalMinor,
    );

    const second = await request(app)
      .post(`/orders/${setup.orderId}/cancel`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`);
    expect(second.status).toBe(409);
    expect(second.body).toEqual({ error: { code: "INVALID_ORDER_STATE" } });
    const refunds = await db.orm.public.ledger_transactions
      .where({ type: "REFUND", order_id: setup.orderId })
      .all();
    expect(refunds).toHaveLength(1);
  });

  it("rejects a dispute without a fault reason and resolves once", async () => {
    const setup = await fundedOrder();
    const receipt = await sampleImage();
    await request(app)
      .post(`/orders/${setup.orderId}/purchase`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.traveller.accessToken}`)
      .attach("receipt", receipt, { filename: "receipt.jpg", contentType: "image/jpeg" })
      .expect(200);

    const noFault = await request(app)
      .post(`/orders/${setup.orderId}/dispute`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`)
      .send({ reason: "changed my mind" });
    expect(noFault.status).toBe(400);
    expect(noFault.body.error.code).toBe("VALIDATION_ERROR");

    const opened = await request(app)
      .post(`/orders/${setup.orderId}/dispute`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.customer.accessToken}`)
      .send({ reason: "WRONG_OR_DAMAGED" })
      .expect(200);
    expect(opened.body.order.status).toBe("DISPUTED");

    const listed = await request(app)
      .get("/admin/disputes")
      .set("Authorization", `Bearer ${setup.admin.accessToken}`)
      .expect(200);
    const dispute = listed.body.disputes.find(
      (row: { orderId: string }) => row.orderId === setup.orderId,
    );
    expect(dispute.reason).toBe("WRONG_OR_DAMAGED");

    const outsider = await request(app)
      .get("/admin/disputes")
      .set("Authorization", `Bearer ${setup.customer.accessToken}`);
    expect(outsider.status).toBe(403);

    const customerBefore = await availableBalanceMinor(setup.customer.userId);
    const resolved = await request(app)
      .post(`/admin/disputes/${dispute.id}/resolve`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.admin.accessToken}`)
      .send({ outcome: "REFUNDED", resolution: "Item did not match the deal." })
      .expect(200);
    expect(resolved.body.order.status).toBe("REFUNDED");
    expect(await availableBalanceMinor(setup.customer.userId)).toBe(
      customerBefore + setup.totalMinor,
    );

    const second = await request(app)
      .post(`/admin/disputes/${dispute.id}/resolve`)
      .set("Origin", ORIGIN)
      .set("Authorization", `Bearer ${setup.admin.accessToken}`)
      .send({ outcome: "COMPLETED", resolution: "Trying again." });
    expect(second.status).toBe(409);
    expect(second.body).toEqual({ error: { code: "INVALID_ORDER_STATE" } });
    const refunds = await db.orm.public.ledger_transactions
      .where({ type: "REFUND", order_id: setup.orderId })
      .all();
    expect(refunds).toHaveLength(1);
  });
});
