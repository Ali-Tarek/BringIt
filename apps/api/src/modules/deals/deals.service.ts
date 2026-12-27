import type { ApiEnv, CreateDealBody, Deal, Order } from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import type { UserRecord } from "../auth/auth.repository.js";
import { getChatHub } from "../chat/chat.hub.js";
import { encryptDeliveryCode, generateDeliveryCode } from "../orders/code.js";
import {
  createOrder,
  createOrderEvent,
} from "../orders/orders.repository.js";
import { getOrder } from "../orders/orders.service.js";
import { findApprovedVerification } from "../verification/verification.repository.js";
import { availableBalanceMinor, recordLedgerMove } from "../wallet/ledger.js";
import {
  createDeal,
  declinePendingDealsForRequest,
  findConversationById,
  findDealById,
  findOrderIdByDealId,
  findRequestById,
  listDealsForConversation,
  lockRequest,
  lockUser,
  requestHasBlockingOrder,
  updateDealStatus,
  withTransaction,
  type ConversationRecord,
  type DealRecord,
  type RequestRecord,
} from "./deals.repository.js";

function asIso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function asDateOnly(value: Date | string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  return asIso(value).slice(0, 10);
}

function todayInCairo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
    new Date(),
  );
}

function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as {
    code?: string;
    sqlState?: string;
    message?: string;
    cause?: unknown;
  };
  return (
    record.code === "23505" ||
    record.sqlState === "23505" ||
    record.message?.includes("deals_one_pending") === true ||
    isUniqueViolation(record.cause)
  );
}

async function requireVerifiedUser(user: UserRecord): Promise<void> {
  const approved = await findApprovedVerification(user.id);
  if (!approved) {
    throw new HttpError(403, "VERIFICATION_REQUIRED");
  }
}

async function toDeal(row: DealRecord): Promise<Deal> {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    itemPriceMinor: row.item_price_minor,
    feeMinor: row.fee_minor,
    deliveryDate: asDateOnly(row.delivery_date),
    status: row.status,
    createdAt: asIso(row.created_at),
    orderId: await findOrderIdByDealId(row.id),
  };
}

async function loadConversation(
  conversationId: string,
): Promise<{ conversation: ConversationRecord; request: RequestRecord }> {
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

function isParticipant(
  user: UserRecord,
  conversation: ConversationRecord,
  request: RequestRecord,
): boolean {
  return user.id === conversation.traveller_id || user.id === request.customer_id;
}

export async function listDeals(
  user: UserRecord,
  conversationId: string,
): Promise<Deal[]> {
  const { conversation, request } = await loadConversation(conversationId);
  if (!isParticipant(user, conversation, request) && !user.is_admin) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const rows = await listDealsForConversation(conversationId);
  return Promise.all(rows.map(toDeal));
}

export async function proposeDeal(
  user: UserRecord,
  conversationId: string,
  body: CreateDealBody,
): Promise<Deal> {
  await requireVerifiedUser(user);
  const { conversation, request } = await loadConversation(conversationId);
  if (user.id !== conversation.traveller_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  if (request.closed_at) {
    throw new HttpError(409, "REQUEST_CLOSED");
  }
  if (await requestHasBlockingOrder(request.id)) {
    throw new HttpError(409, "REQUEST_HAS_ORDER");
  }
  if (!isCalendarDate(body.deliveryDate) || body.deliveryDate < todayInCairo()) {
    throw new HttpError(400, "DELIVERY_DATE_INVALID");
  }
  if (body.deliveryDate > asDateOnly(request.deadline)) {
    throw new HttpError(400, "DELIVERY_DATE_AFTER_DEADLINE");
  }

  try {
    const created = await createDeal({
      conversation_id: conversationId,
      item_price_minor: body.itemPriceMinor,
      fee_minor: body.feeMinor,
      delivery_date: body.deliveryDate,
      status: "PENDING",
    });
    const deal = await toDeal(created);
    getChatHub().emitDeal(conversationId, deal);
    return deal;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "DEAL_ALREADY_PENDING");
    }
    throw error;
  }
}

async function loadDealContext(dealId: string): Promise<{
  deal: DealRecord;
  conversation: ConversationRecord;
  request: RequestRecord;
}> {
  const deal = await findDealById(dealId);
  if (!deal) {
    throw new HttpError(404, "NOT_FOUND");
  }
  const conversation = await findConversationById(deal.conversation_id);
  if (!conversation) {
    throw new HttpError(404, "NOT_FOUND");
  }
  const request = await findRequestById(conversation.request_id);
  if (!request) {
    throw new HttpError(404, "NOT_FOUND");
  }
  return { deal, conversation, request };
}

export async function declineDeal(user: UserRecord, dealId: string): Promise<Deal> {
  const { deal, conversation, request } = await loadDealContext(dealId);
  if (user.id !== request.customer_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  if (deal.status !== "PENDING") {
    throw new HttpError(409, "DEAL_NOT_PENDING");
  }
  const updated = await updateDealStatus(deal.id, "PENDING", "DECLINED");
  if (!updated) {
    throw new HttpError(409, "DEAL_NOT_PENDING");
  }
  const result = await toDeal(updated);
  getChatHub().emitDeal(conversation.id, result);
  return result;
}

export async function withdrawDeal(user: UserRecord, dealId: string): Promise<Deal> {
  const { deal, conversation } = await loadDealContext(dealId);
  if (user.id !== conversation.traveller_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  if (deal.status !== "PENDING") {
    throw new HttpError(409, "DEAL_NOT_PENDING");
  }
  const updated = await updateDealStatus(deal.id, "PENDING", "WITHDRAWN");
  if (!updated) {
    throw new HttpError(409, "DEAL_NOT_PENDING");
  }
  const result = await toDeal(updated);
  getChatHub().emitDeal(conversation.id, result);
  return result;
}

export async function acceptDeal(
  user: UserRecord,
  dealId: string,
  env: ApiEnv,
): Promise<Order> {
  await requireVerifiedUser(user);
  const loaded = await loadDealContext(dealId);
  if (user.id !== loaded.request.customer_id) {
    throw new HttpError(403, "FORBIDDEN");
  }

  const orderId = await withTransaction(async (tx) => {
    const request = await lockRequest(loaded.request.id, tx);
    if (!request) {
      throw new HttpError(404, "NOT_FOUND");
    }
    await lockUser(request.customer_id, tx);

    const deal = await findDealById(dealId, tx);
    if (!deal) {
      throw new HttpError(404, "NOT_FOUND");
    }
    if (deal.status !== "PENDING") {
      throw new HttpError(409, "DEAL_NOT_PENDING");
    }
    if (request.closed_at) {
      throw new HttpError(409, "REQUEST_CLOSED");
    }
    if (await requestHasBlockingOrder(request.id, tx)) {
      throw new HttpError(409, "REQUEST_HAS_ORDER");
    }

    const conversation = await findConversationById(deal.conversation_id, tx);
    if (!conversation) {
      throw new HttpError(404, "NOT_FOUND");
    }

    const totalMinor = deal.item_price_minor + deal.fee_minor;
    const available = await availableBalanceMinor(request.customer_id, tx);
    if (available < totalMinor) {
      throw new HttpError(409, "INSUFFICIENT_BALANCE");
    }

    const accepted = await updateDealStatus(deal.id, "PENDING", "ACCEPTED", tx);
    if (!accepted) {
      throw new HttpError(409, "DEAL_NOT_PENDING");
    }
    await declinePendingDealsForRequest(request.id, deal.id, tx);

    const created = await createOrder(
      {
        deal_id: deal.id,
        status: "FUNDED",
        delivery_code_encrypted: encryptDeliveryCode(
          generateDeliveryCode(),
          env.FILE_ENCRYPTION_KEY,
        ),
        code_attempts: 0,
      },
      tx,
    );
    await createOrderEvent(
      {
        order_id: created.id,
        actor_id: user.id,
        from_status: null,
        to_status: "FUNDED",
      },
      tx,
    );
    await recordLedgerMove(
      {
        type: "HOLD",
        orderId: created.id,
        userId: request.customer_id,
        amountMinor: totalMinor,
      },
      tx,
    );
    return created.id;
  });

  const order = await getOrder(user, orderId, env);
  const deal = await findDealById(dealId);
  if (deal) {
    getChatHub().emitDeal(deal.conversation_id, await toDeal(deal));
  }
  return order;
}
