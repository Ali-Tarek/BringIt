import { randomUUID } from "node:crypto";
import type {
  ApiEnv,
  CreateTopupBody,
  CreateTopupResponse,
  Topup,
  Wallet,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import type { UserRecord } from "../auth/auth.repository.js";
import type { PaymentProvider } from "../payments/provider.js";
import { verifyTransactionHmac } from "../payments/hmac.js";
import { availableBalanceMinor, recordLedgerMove } from "./ledger.js";
import {
  createTopup,
  findTopupById,
  findTopupByReference,
  findWebhookEvent,
  heldBalanceMinor,
  insertWebhookEvent,
  listWalletHistory,
  markTopupFailed,
  markTopupPaid,
  markWebhookProcessed,
  withTransaction,
} from "./wallet.repository.js";

function asIso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function asBool(value: unknown): boolean {
  return value === true || value === "true";
}

function toTopup(row: {
  id: string;
  amount_minor: number;
  status: "PENDING" | "PAID" | "FAILED";
  created_at: Date | string;
}): Topup {
  return {
    id: row.id,
    amountMinor: row.amount_minor,
    status: row.status,
    createdAt: asIso(row.created_at),
  };
}

export async function getWallet(user: UserRecord): Promise<Wallet> {
  const history = await listWalletHistory(user.id);
  return {
    availableMinor: await availableBalanceMinor(user.id),
    heldMinor: await heldBalanceMinor(user.id),
    history: history.map((item) => ({
      id: item.id,
      type: item.type,
      direction: item.direction,
      amountMinor: item.amountMinor,
      createdAt: asIso(item.createdAt),
    })),
  };
}

export async function startTopup(
  user: UserRecord,
  body: CreateTopupBody,
  env: ApiEnv,
  provider: PaymentProvider,
): Promise<CreateTopupResponse> {
  const merchantReference = randomUUID();
  const topup = await createTopup({
    user_id: user.id,
    amount_minor: body.amountMinor,
    merchant_reference: merchantReference,
    status: "PENDING",
  });
  const apiPublicUrl = env.API_PUBLIC_URL ?? `http://localhost:${env.PORT}`;
  try {
    const intention = await provider.createIntention({
      amountMinor: body.amountMinor,
      merchantReference,
      customer: { name: user.name, email: user.email },
      notificationUrl: `${apiPublicUrl}/webhooks/paymob`,
      redirectionUrl: `${env.WEB_ORIGIN}/wallet/return?topupId=${topup.id}`,
    });
    return { topup: toTopup(topup), checkoutUrl: intention.checkoutUrl };
  } catch {
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR");
  }
}

export async function getTopup(user: UserRecord, id: string): Promise<Topup> {
  const topup = await findTopupById(id);
  if (!topup || topup.user_id !== user.id) {
    throw new HttpError(404, "NOT_FOUND");
  }
  return toTopup(topup);
}

function merchantReferenceFrom(obj: Record<string, unknown>): string {
  const order = (obj.order ?? {}) as Record<string, unknown>;
  const value = order.merchant_order_id ?? obj.merchant_order_id;
  return typeof value === "string" ? value : "";
}

export async function applyPaymobWebhook(
  payload: unknown,
  hmac: string,
  env: ApiEnv,
): Promise<void> {
  const secret = env.PAYMOB_HMAC_SECRET;
  if (!secret) {
    throw new HttpError(500, "INTERNAL_ERROR");
  }
  if (!payload || typeof payload !== "object") {
    throw new HttpError(401, "INVALID_HMAC");
  }
  const obj = (payload as { obj?: unknown }).obj;
  if (!obj || typeof obj !== "object") {
    throw new HttpError(401, "INVALID_HMAC");
  }
  const transaction = obj as Record<string, unknown>;
  if (!verifyTransactionHmac(transaction, hmac, secret)) {
    throw new HttpError(401, "INVALID_HMAC");
  }

  const pending = asBool(transaction.pending);
  const success = asBool(transaction.success);
  if (pending) {
    return;
  }

  const txnId = String(transaction.id ?? "");
  if (!txnId) {
    throw new HttpError(400, "VALIDATION_ERROR");
  }
  const eventKey = `${txnId}:${success ? "success" : "failed"}`;

  await withTransaction(async (tx) => {
    const existing = await findWebhookEvent(eventKey, tx);
    if (existing) {
      return;
    }
    const event = await insertWebhookEvent({ event_key: eventKey, payload }, tx);

    const reference = merchantReferenceFrom(transaction);
    const topup = reference ? await findTopupByReference(reference, tx) : null;
    const amount = Number(transaction.amount_cents);
    const currency = String(transaction.currency ?? "");

    if (!success) {
      if (topup) {
        await markTopupFailed(topup.id, txnId, tx);
      }
      await markWebhookProcessed(event.id, tx);
      return;
    }

    if (
      !topup ||
      topup.status !== "PENDING" ||
      !Number.isInteger(amount) ||
      amount !== topup.amount_minor ||
      currency !== "EGP"
    ) {
      await markWebhookProcessed(event.id, tx);
      return;
    }

    const paid = await markTopupPaid(topup.id, txnId, tx);
    if (!paid) {
      await markWebhookProcessed(event.id, tx);
      return;
    }
    await recordLedgerMove(
      {
        type: "TOPUP",
        topupId: paid.id,
        userId: paid.user_id,
        amountMinor: paid.amount_minor,
      },
      tx,
    );
    await markWebhookProcessed(event.id, tx);
  });
}
