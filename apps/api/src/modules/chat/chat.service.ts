import type {
  ChatMessage,
  ConversationSummary,
  CreateMessageBody,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import type { UserRecord } from "../auth/auth.repository.js";
import { findApprovedVerification } from "../verification/verification.repository.js";
import { getChatHub } from "./chat.hub.js";
import {
  conversationHasDispute,
  createConversation,
  createMessage,
  findConversationById,
  findConversationByRequestAndTraveller,
  findRequestById,
  listConversationsForRequests,
  listConversationsForTraveller,
  listMessages,
  listRequestsByCustomer,
  type ConversationRecord,
  type MessageRecord,
  type RequestOwnerRecord,
} from "./chat.repository.js";

function asIso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function toMessage(row: MessageRecord): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: asIso(row.created_at),
  };
}

function toConversation(
  row: ConversationRecord,
  request: RequestOwnerRecord,
): ConversationSummary {
  return {
    id: row.id,
    requestId: row.request_id,
    requestTitle: request.title,
    customerId: request.customer_id,
    travellerId: row.traveller_id,
    createdAt: asIso(row.created_at),
  };
}

async function requireVerifiedUser(user: UserRecord): Promise<void> {
  const approved = await findApprovedVerification(user.id);
  if (!approved) {
    throw new HttpError(403, "VERIFICATION_REQUIRED");
  }
}

async function loadConversationContext(conversationId: string): Promise<{
  conversation: ConversationRecord;
  request: RequestOwnerRecord;
}> {
  const conversation = await findConversationById(conversationId);
  if (!conversation) {
    throw new HttpError(404, "NOT_FOUND");
  }
  const request = await findRequestById(conversation.request_id);
  if (!request) {
    throw new HttpError(404, "NOT_FOUND");
  }
  return { conversation, request };
}

export async function canReadConversation(
  user: UserRecord,
  conversation: ConversationRecord,
  request: RequestOwnerRecord,
): Promise<boolean> {
  if (user.id === conversation.traveller_id || user.id === request.customer_id) {
    return true;
  }
  if (user.is_admin && (await conversationHasDispute(conversation.id))) {
    return true;
  }
  return false;
}

export async function assertCanReadConversation(
  user: UserRecord,
  conversationId: string,
): Promise<{ conversation: ConversationRecord; request: RequestOwnerRecord }> {
  const context = await loadConversationContext(conversationId);
  if (!(await canReadConversation(user, context.conversation, context.request))) {
    throw new HttpError(403, "FORBIDDEN");
  }
  return context;
}

function isParticipant(
  user: UserRecord,
  conversation: ConversationRecord,
  request: RequestOwnerRecord,
): boolean {
  return user.id === conversation.traveller_id || user.id === request.customer_id;
}

export async function startConversation(
  user: UserRecord,
  requestId: string,
): Promise<ConversationSummary> {
  await requireVerifiedUser(user);
  const request = await findRequestById(requestId);
  if (!request) {
    throw new HttpError(404, "NOT_FOUND");
  }
  if (request.customer_id === user.id) {
    throw new HttpError(403, "OWN_REQUEST");
  }
  if (request.closed_at) {
    throw new HttpError(409, "REQUEST_CLOSED");
  }
  const existing = await findConversationByRequestAndTraveller(
    requestId,
    user.id,
  );
  const conversation =
    existing ??
    (await createConversation({
      request_id: requestId,
      traveller_id: user.id,
    }));
  return toConversation(conversation, request);
}

export async function listMyConversations(
  user: UserRecord,
): Promise<ConversationSummary[]> {
  const asTraveller = await listConversationsForTraveller(user.id);
  const myRequests = await listRequestsByCustomer(user.id);
  const asCustomer = await listConversationsForRequests(
    myRequests.map((row) => row.id),
  );
  const byId = new Map<string, ConversationRecord>();
  for (const row of [...asTraveller, ...asCustomer]) {
    byId.set(row.id, row);
  }
  const requestCache = new Map<string, RequestOwnerRecord>();
  for (const request of myRequests) {
    requestCache.set(request.id, request);
  }
  const summaries: ConversationSummary[] = [];
  for (const conversation of byId.values()) {
    let request = requestCache.get(conversation.request_id);
    if (!request) {
      const loaded = await findRequestById(conversation.request_id);
      if (!loaded) {
        continue;
      }
      request = loaded;
      requestCache.set(loaded.id, loaded);
    }
    summaries.push(toConversation(conversation, request));
  }
  summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return summaries;
}

export async function getConversation(
  user: UserRecord,
  conversationId: string,
): Promise<ConversationSummary> {
  const { conversation, request } = await assertCanReadConversation(
    user,
    conversationId,
  );
  return toConversation(conversation, request);
}

export async function getMessages(
  user: UserRecord,
  conversationId: string,
  after?: string,
): Promise<ChatMessage[]> {
  await assertCanReadConversation(user, conversationId);
  const rows = await listMessages(conversationId);
  const messages = rows.map(toMessage);
  if (!after) {
    return messages;
  }
  return messages.filter((message) => message.createdAt > after);
}

export async function postMessage(
  user: UserRecord,
  conversationId: string,
  body: CreateMessageBody,
): Promise<ChatMessage> {
  await requireVerifiedUser(user);
  const { conversation, request } = await loadConversationContext(conversationId);
  if (!isParticipant(user, conversation, request)) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const saved = await createMessage({
    conversation_id: conversationId,
    sender_id: user.id,
    body: body.body,
  });
  const message = toMessage(saved);
  getChatHub().emitMessage(conversationId, message);
  return message;
}
