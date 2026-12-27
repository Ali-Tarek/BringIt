import { db } from "../../prisma/db.js";
import type { QueryClient } from "./ledger.js";

export type TopupRecord = {
  id: string;
  user_id: string;
  amount_minor: number;
  merchant_reference: string;
  provider_txn_id: string | null;
  status: "PENDING" | "PAID" | "FAILED";
  created_at: Date | string;
};

export type WebhookEventRecord = {
  id: string;
  event_key: string;
  payload: unknown;
  received_at: Date | string;
  processed_at: Date | string | null;
};

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

export async function createTopup(input: {
  user_id: string;
  amount_minor: number;
  merchant_reference: string;
  status: "PENDING";
}): Promise<TopupRecord> {
  return db.orm.public.topups.create(input);
}

export async function findTopupById(id: string): Promise<TopupRecord | null> {
  return db.orm.public.topups.where({ id }).first();
}

export async function findTopupByReference(
  merchantReference: string,
  tx?: QueryClient,
): Promise<TopupRecord | null> {
  return client(tx)
    .orm.public.topups.where({ merchant_reference: merchantReference })
    .first();
}

export async function markTopupPaid(
  id: string,
  providerTxnId: string,
  tx?: QueryClient,
): Promise<TopupRecord | null> {
  return client(tx)
    .orm.public.topups.where({ id, status: "PENDING" })
    .updateFirst({ status: "PAID", provider_txn_id: providerTxnId });
}

export async function markTopupFailed(
  id: string,
  providerTxnId: string,
  tx?: QueryClient,
): Promise<TopupRecord | null> {
  return client(tx)
    .orm.public.topups.where({ id, status: "PENDING" })
    .updateFirst({ status: "FAILED", provider_txn_id: providerTxnId });
}

export async function insertWebhookEvent(
  input: { event_key: string; payload: unknown },
  tx?: QueryClient,
): Promise<WebhookEventRecord> {
  return client(tx).orm.public.webhook_events.create({
    event_key: input.event_key,
    payload: input.payload as never,
  });
}

export async function findWebhookEvent(
  eventKey: string,
  tx?: QueryClient,
): Promise<WebhookEventRecord | null> {
  return client(tx).orm.public.webhook_events.where({ event_key: eventKey }).first();
}

export async function markWebhookProcessed(
  id: string,
  tx?: QueryClient,
): Promise<void> {
  await client(tx)
    .orm.public.webhook_events.where({ id })
    .updateFirst({ processed_at: new Date() });
}

export async function listWalletHistory(userId: string) {
  const entries = await db.orm.public.ledger_entries
    .where({ user_id: userId, account: "WALLET" })
    .all();
  const items = [];
  for (const entry of entries) {
    const tx = await db.orm.public.ledger_transactions
      .where({ id: entry.transaction_id })
      .first();
    if (!tx) {
      continue;
    }
    items.push({
      id: entry.id,
      type: tx.type,
      direction: entry.direction,
      amountMinor: entry.amount_minor,
      createdAt: tx.created_at,
    });
  }
  items.sort((a, b) => {
    const left = a.createdAt instanceof Date ? a.createdAt.getTime() : new Date(a.createdAt).getTime();
    const right = b.createdAt instanceof Date ? b.createdAt.getTime() : new Date(b.createdAt).getTime();
    return right - left;
  });
  return items;
}

const OPEN_ORDER_STATUSES = [
  "FUNDED",
  "PURCHASED",
  "IN_TRANSIT",
  "DISPUTED",
] as const;

export async function heldBalanceMinor(userId: string): Promise<number> {
  const requests = await db.orm.public.requests.where({ customer_id: userId }).all();
  let held = 0;
  for (const request of requests) {
    const conversations = await db.orm.public.conversations
      .where({ request_id: request.id })
      .all();
    for (const conversation of conversations) {
      const deals = await db.orm.public.deals
        .where({ conversation_id: conversation.id, status: "ACCEPTED" })
        .all();
      for (const deal of deals) {
        const order = await db.orm.public.orders.where({ deal_id: deal.id }).first();
        if (
          order &&
          OPEN_ORDER_STATUSES.includes(
            order.status as (typeof OPEN_ORDER_STATUSES)[number],
          )
        ) {
          held += deal.item_price_minor + deal.fee_minor;
        }
      }
    }
  }
  return held;
}

export async function withTransaction<T>(
  fn: (tx: QueryClient) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn(tx));
}

export type WithdrawalRecord = {
  id: string;
  user_id: string;
  method: "INSTAPAY" | "MOBILE_WALLET" | "BANK";
  destination: string;
  amount_minor: number;
  status: "PENDING" | "PAID" | "REJECTED";
  created_at: Date | string;
  processed_at: Date | string | null;
  processed_by: string | null;
};

export async function lockUser(id: string, tx: QueryClient): Promise<void> {
  await tx.orm.public.users.where({ id }).forUpdate().first();
}

export async function createWithdrawal(
  input: {
    user_id: string;
    method: WithdrawalRecord["method"];
    destination: string;
    amount_minor: number;
    status: "PENDING";
  },
  tx: QueryClient,
): Promise<WithdrawalRecord> {
  return tx.orm.public.withdrawals.create(input);
}

export async function findWithdrawalById(
  id: string,
  tx?: QueryClient,
): Promise<WithdrawalRecord | null> {
  return client(tx).orm.public.withdrawals.where({ id }).first();
}

export async function listWithdrawalsForUser(
  userId: string,
): Promise<WithdrawalRecord[]> {
  return db.orm.public.withdrawals
    .where({ user_id: userId })
    .orderBy((row) => row.created_at.desc())
    .all();
}

export async function listAllWithdrawals(): Promise<WithdrawalRecord[]> {
  return db.orm.public.withdrawals.orderBy((row) => row.created_at.desc()).all();
}

export async function markWithdrawalProcessed(
  id: string,
  status: "PAID" | "REJECTED",
  processedBy: string,
  tx: QueryClient,
): Promise<WithdrawalRecord | null> {
  return tx.orm.public.withdrawals.where({ id, status: "PENDING" }).updateFirst({
    status,
    processed_at: new Date(),
    processed_by: processedBy,
  });
}

export async function findUserNameEmail(
  id: string,
): Promise<{ name: string; email: string } | null> {
  const user = await db.orm.public.users.where({ id }).first();
  if (!user) {
    return null;
  }
  return { name: user.name, email: user.email };
}
