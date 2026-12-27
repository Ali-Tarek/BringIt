import type { DealStatus } from "@bringit/shared";
import { db } from "../../prisma/db.js";
import type { QueryClient } from "../wallet/ledger.js";

export type DealRecord = {
  id: string;
  conversation_id: string;
  item_price_minor: number;
  fee_minor: number;
  delivery_date: Date | string;
  status: DealStatus;
  created_at: Date | string;
};

export type ConversationRecord = {
  id: string;
  request_id: string;
  traveller_id: string;
  created_at: Date | string;
};

export type RequestRecord = {
  id: string;
  customer_id: string;
  title: string;
  deadline: Date | string;
  closed_at: Date | string | null;
};

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

export async function withTransaction<T>(
  fn: (tx: QueryClient) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn(tx));
}

export async function findConversationById(
  id: string,
  tx?: QueryClient,
): Promise<ConversationRecord | null> {
  return client(tx).orm.public.conversations.where({ id }).first();
}

export async function findRequestById(
  id: string,
  tx?: QueryClient,
): Promise<RequestRecord | null> {
  return client(tx).orm.public.requests.where({ id }).first();
}

export async function lockRequest(
  id: string,
  tx: QueryClient,
): Promise<RequestRecord | null> {
  return tx.orm.public.requests.where({ id }).forUpdate().first();
}

export async function lockUser(id: string, tx: QueryClient): Promise<void> {
  await tx.orm.public.users.where({ id }).forUpdate().first();
}

export async function findDealById(
  id: string,
  tx?: QueryClient,
): Promise<DealRecord | null> {
  return client(tx).orm.public.deals.where({ id }).first();
}

export async function listDealsForConversation(
  conversationId: string,
  tx?: QueryClient,
): Promise<DealRecord[]> {
  return client(tx)
    .orm.public.deals.where({ conversation_id: conversationId })
    .orderBy((row) => row.created_at.asc())
    .all();
}

export async function createDeal(
  input: {
    conversation_id: string;
    item_price_minor: number;
    fee_minor: number;
    delivery_date: string;
    status: "PENDING";
  },
  tx?: QueryClient,
): Promise<DealRecord> {
  return client(tx).orm.public.deals.create(input);
}

export async function updateDealStatus(
  id: string,
  from: DealStatus,
  to: DealStatus,
  tx?: QueryClient,
): Promise<DealRecord | null> {
  return client(tx)
    .orm.public.deals.where({ id, status: from })
    .updateFirst({ status: to });
}

export async function listConversationsForRequest(
  requestId: string,
  tx?: QueryClient,
): Promise<ConversationRecord[]> {
  return client(tx).orm.public.conversations.where({ request_id: requestId }).all();
}

export async function declinePendingDealsForRequest(
  requestId: string,
  exceptDealId: string,
  tx: QueryClient,
): Promise<void> {
  const conversations = await listConversationsForRequest(requestId, tx);
  for (const conversation of conversations) {
    const pending = await tx.orm.public.deals
      .where({ conversation_id: conversation.id, status: "PENDING" })
      .all();
    for (const deal of pending) {
      if (deal.id === exceptDealId) {
        continue;
      }
      await tx.orm.public.deals
        .where({ id: deal.id, status: "PENDING" })
        .updateFirst({ status: "DECLINED" });
    }
  }
}

const BLOCKING_ORDER_STATUSES = [
  "FUNDED",
  "PURCHASED",
  "IN_TRANSIT",
  "DISPUTED",
  "COMPLETED",
] as const;

export async function requestHasBlockingOrder(
  requestId: string,
  tx?: QueryClient,
): Promise<boolean> {
  const conversations = await listConversationsForRequest(requestId, tx);
  for (const conversation of conversations) {
    const deals = await client(tx)
      .orm.public.deals.where({ conversation_id: conversation.id })
      .all();
    for (const deal of deals) {
      const order = await client(tx)
        .orm.public.orders.where({ deal_id: deal.id })
        .first();
      if (
        order &&
        BLOCKING_ORDER_STATUSES.includes(
          order.status as (typeof BLOCKING_ORDER_STATUSES)[number],
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

export async function findOrderIdByDealId(
  dealId: string,
  tx?: QueryClient,
): Promise<string | null> {
  const order = await client(tx).orm.public.orders.where({ deal_id: dealId }).first();
  return order?.id ?? null;
}
