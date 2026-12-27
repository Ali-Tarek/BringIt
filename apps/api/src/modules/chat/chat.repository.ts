import { db } from "../../prisma/db.js";

export type ConversationRecord = {
  id: string;
  request_id: string;
  traveller_id: string;
  created_at: Date | string;
};

export type MessageRecord = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: Date | string;
};

export type RequestOwnerRecord = {
  id: string;
  customer_id: string;
  title: string;
  closed_at: Date | string | null;
};

export async function findRequestById(
  id: string,
): Promise<RequestOwnerRecord | null> {
  return db.orm.public.requests.where({ id }).first();
}

export async function findConversationById(
  id: string,
): Promise<ConversationRecord | null> {
  return db.orm.public.conversations.where({ id }).first();
}

export async function findConversationByRequestAndTraveller(
  requestId: string,
  travellerId: string,
): Promise<ConversationRecord | null> {
  return db.orm.public.conversations
    .where({ request_id: requestId, traveller_id: travellerId })
    .first();
}

export async function createConversation(input: {
  request_id: string;
  traveller_id: string;
}): Promise<ConversationRecord> {
  return db.orm.public.conversations.create(input);
}

export async function listConversationsForTraveller(
  travellerId: string,
): Promise<ConversationRecord[]> {
  return db.orm.public.conversations
    .where({ traveller_id: travellerId })
    .orderBy((row) => row.created_at.desc())
    .all();
}

export async function listConversationsForRequests(
  requestIds: string[],
): Promise<ConversationRecord[]> {
  if (requestIds.length === 0) {
    return [];
  }
  return db.orm.public.conversations
    .where((row) => row.request_id.in(requestIds))
    .orderBy((row) => row.created_at.desc())
    .all();
}

export async function listRequestsByCustomer(
  customerId: string,
): Promise<RequestOwnerRecord[]> {
  return db.orm.public.requests.where({ customer_id: customerId }).all();
}

export async function createMessage(input: {
  conversation_id: string;
  sender_id: string;
  body: string;
}): Promise<MessageRecord> {
  return db.orm.public.messages.create(input);
}

export async function listMessages(
  conversationId: string,
): Promise<MessageRecord[]> {
  return db.orm.public.messages
    .where({ conversation_id: conversationId })
    .orderBy((row) => row.created_at.asc())
    .all();
}

export async function conversationHasDispute(
  conversationId: string,
): Promise<boolean> {
  const deals = await db.orm.public.deals
    .where({ conversation_id: conversationId })
    .all();
  for (const deal of deals) {
    const order = await db.orm.public.orders.where({ deal_id: deal.id }).first();
    if (!order) {
      continue;
    }
    const dispute = await db.orm.public.disputes
      .where({ order_id: order.id })
      .first();
    if (dispute) {
      return true;
    }
  }
  return false;
}
