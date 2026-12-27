import type { OrderStatus } from "@bringit/shared";
import { db } from "../../prisma/db.js";
import type { QueryClient } from "../wallet/ledger.js";
import type { ConversationRecord, DealRecord, RequestRecord } from "../deals/deals.repository.js";

export type OrderRecord = {
  id: string;
  deal_id: string;
  status: OrderStatus;
  delivery_code_encrypted: string;
  code_attempts: number;
  receipt_url: string | null;
  created_at: Date | string;
};

export type OrderEventRecord = {
  id: string;
  order_id: string;
  actor_id: string | null;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  created_at: Date | string;
};

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

export async function withTransaction<T>(
  fn: (tx: QueryClient) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn(tx));
}

export async function createOrder(
  input: {
    deal_id: string;
    status: "FUNDED";
    delivery_code_encrypted: string;
    code_attempts: number;
  },
  tx: QueryClient,
): Promise<OrderRecord> {
  return tx.orm.public.orders.create(input);
}

export async function createOrderEvent(
  input: {
    order_id: string;
    actor_id: string | null;
    from_status: OrderStatus | null;
    to_status: OrderStatus;
  },
  tx: QueryClient,
): Promise<OrderEventRecord> {
  return tx.orm.public.order_events.create(input);
}

export async function findOrderById(
  id: string,
  tx?: QueryClient,
): Promise<OrderRecord | null> {
  return client(tx).orm.public.orders.where({ id }).first();
}

export async function lockOrder(
  id: string,
  tx: QueryClient,
): Promise<OrderRecord | null> {
  return tx.orm.public.orders.where({ id }).forUpdate().first();
}

export async function transitionOrder(
  id: string,
  from: OrderStatus,
  to: OrderStatus,
  extra: { receipt_url?: string } = {},
  tx?: QueryClient,
): Promise<OrderRecord | null> {
  return client(tx)
    .orm.public.orders.where({ id, status: from })
    .updateFirst({ status: to, ...extra });
}

export async function setCodeAttempts(
  id: string,
  codeAttempts: number,
  tx: QueryClient,
): Promise<void> {
  await tx.orm.public.orders.where({ id }).updateFirst({ code_attempts: codeAttempts });
}

export async function listOrderEvents(
  orderId: string,
  tx?: QueryClient,
): Promise<OrderEventRecord[]> {
  return client(tx)
    .orm.public.order_events.where({ order_id: orderId })
    .orderBy((row) => row.created_at.asc())
    .all();
}

export async function findDealById(
  id: string,
  tx?: QueryClient,
): Promise<DealRecord | null> {
  return client(tx).orm.public.deals.where({ id }).first();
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

export async function listOrdersForCustomer(customerId: string): Promise<OrderRecord[]> {
  const requests = await db.orm.public.requests.where({ customer_id: customerId }).all();
  const orders: OrderRecord[] = [];
  for (const request of requests) {
    const conversations = await db.orm.public.conversations
      .where({ request_id: request.id })
      .all();
    for (const conversation of conversations) {
      const deals = await db.orm.public.deals
        .where({ conversation_id: conversation.id })
        .all();
      for (const deal of deals) {
        const order = await db.orm.public.orders.where({ deal_id: deal.id }).first();
        if (order) {
          orders.push(order);
        }
      }
    }
  }
  return orders;
}

export async function listOrdersForTraveller(travellerId: string): Promise<OrderRecord[]> {
  const conversations = await db.orm.public.conversations
    .where({ traveller_id: travellerId })
    .all();
  const orders: OrderRecord[] = [];
  for (const conversation of conversations) {
    const deals = await db.orm.public.deals
      .where({ conversation_id: conversation.id })
      .all();
    for (const deal of deals) {
      const order = await db.orm.public.orders.where({ deal_id: deal.id }).first();
      if (order) {
        orders.push(order);
      }
    }
  }
  return orders;
}

export type DisputeRecord = {
  id: string;
  order_id: string;
  opened_by: string;
  reason: string;
  resolution: string | null;
  resolved_by: string | null;
  created_at: Date | string;
  resolved_at: Date | string | null;
};

export async function createDispute(
  input: {
    order_id: string;
    opened_by: string;
    reason: string;
  },
  tx: QueryClient,
) {
  return tx.orm.public.disputes.create(input);
}

export async function findDisputeById(
  id: string,
  tx?: QueryClient,
): Promise<DisputeRecord | null> {
  return client(tx).orm.public.disputes.where({ id }).first();
}

export async function findOpenDispute(orderId: string, tx?: QueryClient) {
  return client(tx)
    .orm.public.disputes.where({ order_id: orderId, resolved_at: null })
    .first();
}

export async function listDisputes(): Promise<DisputeRecord[]> {
  return db.orm.public.disputes.orderBy((row) => row.created_at.desc()).all();
}

export async function resolveOpenDispute(
  id: string,
  input: {
    resolution: string;
    resolved_by: string;
    resolved_at: Date;
  },
  tx: QueryClient,
) {
  return tx.orm.public.disputes
    .where({ id, resolved_at: null })
    .updateFirst(input);
}

export async function findReleaseLedger(orderId: string, tx?: QueryClient) {
  return client(tx)
    .orm.public.ledger_transactions.where({ type: "RELEASE", order_id: orderId })
    .first();
}
