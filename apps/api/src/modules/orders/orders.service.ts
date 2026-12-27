import { randomUUID } from "node:crypto";
import {
  disputeReasonSchema,
  type AdminDispute,
  type ApiEnv,
  type DisputeOrderBody,
  type Order,
  type OrderSummary,
  type ReleaseOrderBody,
  type ResolveOrderBody,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import {
  detectStoredImageMime,
  normalizeIdImage,
  type StorageProvider,
} from "../../storage/index.js";
import type { UserRecord } from "../auth/auth.repository.js";
import { recordLedgerMove } from "../wallet/ledger.js";
import {
  decryptDeliveryCode,
  deliveryCodesMatch,
  MAX_CODE_ATTEMPTS,
} from "./code.js";
import {
  createDispute,
  createOrderEvent,
  findConversationById,
  findDealById,
  findDisputeById,
  findOpenDispute,
  findOrderById,
  findReleaseLedger,
  findRequestById,
  listDisputes,
  listOrderEvents,
  listOrdersForCustomer,
  listOrdersForTraveller,
  lockOrder,
  resolveOpenDispute,
  setCodeAttempts,
  transitionOrder,
  withTransaction,
  type OrderRecord,
} from "./orders.repository.js";
import { requireOrderTransition, type OrderTransition } from "./state-machine.js";

function asIso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function asDateOnly(value: Date | string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  return asIso(value).slice(0, 10);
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
    isUniqueViolation(record.cause)
  );
}

type OrderContext = {
  order: OrderRecord;
  deal: NonNullable<Awaited<ReturnType<typeof findDealById>>>;
  conversation: NonNullable<Awaited<ReturnType<typeof findConversationById>>>;
  request: NonNullable<Awaited<ReturnType<typeof findRequestById>>>;
};

async function loadOrderContext(orderId: string): Promise<OrderContext> {
  const order = await findOrderById(orderId);
  if (!order) {
    throw new HttpError(404, "NOT_FOUND");
  }
  const deal = await findDealById(order.deal_id);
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
  return { order, deal, conversation, request };
}

function canViewOrder(user: UserRecord, context: OrderContext): boolean {
  return (
    user.is_admin ||
    user.id === context.request.customer_id ||
    user.id === context.conversation.traveller_id
  );
}

function canOpenReceipt(user: UserRecord, context: OrderContext): boolean {
  return canViewOrder(user, context);
}

async function toOrder(
  context: OrderContext,
  user: UserRecord,
  env: ApiEnv,
  includeEvents: boolean,
): Promise<Order> {
  const totalMinor = context.deal.item_price_minor + context.deal.fee_minor;
  const showCode =
    user.id === context.request.customer_id && context.order.status === "IN_TRANSIT";
  const events = includeEvents
    ? (await listOrderEvents(context.order.id)).map((event) => ({
        id: event.id,
        actorId: event.actor_id,
        fromStatus: event.from_status,
        toStatus: event.to_status,
        createdAt: asIso(event.created_at),
      }))
    : [];

  return {
    id: context.order.id,
    dealId: context.deal.id,
    requestId: context.request.id,
    requestTitle: context.request.title,
    conversationId: context.conversation.id,
    customerId: context.request.customer_id,
    travellerId: context.conversation.traveller_id,
    status: context.order.status,
    itemPriceMinor: context.deal.item_price_minor,
    feeMinor: context.deal.fee_minor,
    totalMinor,
    deliveryDate: asDateOnly(context.deal.delivery_date),
    receiptAvailable: Boolean(context.order.receipt_url),
    deliveryCode: showCode
      ? decryptDeliveryCode(
          context.order.delivery_code_encrypted,
          env.FILE_ENCRYPTION_KEY,
        )
      : null,
    codeAttempts: context.order.code_attempts,
    codeLocked: context.order.code_attempts >= MAX_CODE_ATTEMPTS,
    createdAt: asIso(context.order.created_at),
    events,
  };
}

async function applyTransition(input: {
  orderId: string;
  actorId: string | null;
  transition: OrderTransition;
  extra?: { receipt_url?: string };
}): Promise<OrderRecord> {
  return withTransaction(async (tx) => {
    const locked = await lockOrder(input.orderId, tx);
    if (!locked) {
      throw new HttpError(404, "NOT_FOUND");
    }
    const next = requireOrderTransition(locked.status, input.transition);
    const updated = await transitionOrder(
      locked.id,
      locked.status,
      next,
      input.extra ?? {},
      tx,
    );
    if (!updated) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    await createOrderEvent(
      {
        order_id: locked.id,
        actor_id: input.actorId,
        from_status: locked.status,
        to_status: next,
      },
      tx,
    );
    return updated;
  });
}

export async function listMyOrders(
  user: UserRecord,
  env: ApiEnv,
): Promise<OrderSummary[]> {
  const rows = [
    ...(await listOrdersForCustomer(user.id)),
    ...(await listOrdersForTraveller(user.id)),
  ];
  const byId = new Map<string, OrderRecord>();
  for (const row of rows) {
    byId.set(row.id, row);
  }
  const summaries: OrderSummary[] = [];
  for (const row of byId.values()) {
    const context = await loadOrderContext(row.id);
    const order = await toOrder(context, user, env, false);
    const { events: _events, ...summary } = order;
    void _events;
    summaries.push(summary);
  }
  summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return summaries;
}

export async function getOrder(
  user: UserRecord,
  orderId: string,
  env: ApiEnv,
): Promise<Order> {
  const context = await loadOrderContext(orderId);
  if (!canViewOrder(user, context)) {
    throw new HttpError(403, "FORBIDDEN");
  }
  return toOrder(context, user, env, true);
}

export async function purchaseOrder(
  user: UserRecord,
  orderId: string,
  receipt: Buffer | undefined,
  env: ApiEnv,
  storage: StorageProvider,
): Promise<Order> {
  if (!receipt) {
    throw new HttpError(400, "RECEIPT_REQUIRED");
  }
  const context = await loadOrderContext(orderId);
  if (user.id !== context.conversation.traveller_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  requireOrderTransition(context.order.status, "purchase");

  const image = await normalizeIdImage(receipt);
  const key = randomUUID();
  await storage.put(key, image, "receipt");
  try {
    await applyTransition({
      orderId,
      actorId: user.id,
      transition: "purchase",
      extra: { receipt_url: key },
    });
  } catch (error) {
    await storage.delete(key, "receipt");
    throw error;
  }
  return getOrder(user, orderId, env);
}

export async function shipOrder(
  user: UserRecord,
  orderId: string,
  env: ApiEnv,
): Promise<Order> {
  const context = await loadOrderContext(orderId);
  if (user.id !== context.conversation.traveller_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  await applyTransition({
    orderId,
    actorId: user.id,
    transition: "ship",
  });
  return getOrder(user, orderId, env);
}

export async function cancelOrder(
  user: UserRecord,
  orderId: string,
  env: ApiEnv,
): Promise<Order> {
  const context = await loadOrderContext(orderId);
  if (
    user.id !== context.request.customer_id &&
    user.id !== context.conversation.traveller_id
  ) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const totalMinor = context.deal.item_price_minor + context.deal.fee_minor;

  await withTransaction(async (tx) => {
    const locked = await lockOrder(orderId, tx);
    if (!locked) {
      throw new HttpError(404, "NOT_FOUND");
    }
    const next = requireOrderTransition(locked.status, "cancel");
    const updated = await transitionOrder(locked.id, locked.status, next, {}, tx);
    if (!updated) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    await createOrderEvent(
      {
        order_id: locked.id,
        actor_id: user.id,
        from_status: locked.status,
        to_status: next,
      },
      tx,
    );
    await recordLedgerMove(
      {
        type: "REFUND",
        orderId: locked.id,
        userId: context.request.customer_id,
        amountMinor: totalMinor,
      },
      tx,
    );
  });

  return getOrder(user, orderId, env);
}

export async function releaseOrder(
  user: UserRecord,
  orderId: string,
  body: ReleaseOrderBody,
  env: ApiEnv,
): Promise<Order> {
  const context = await loadOrderContext(orderId);
  if (user.id !== context.conversation.traveller_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const totalMinor = context.deal.item_price_minor + context.deal.fee_minor;

  const outcome = await withTransaction(async (tx) => {
    const locked = await lockOrder(orderId, tx);
    if (!locked) {
      throw new HttpError(404, "NOT_FOUND");
    }
    if (locked.status === "COMPLETED" || (await findReleaseLedger(locked.id, tx))) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    const next = requireOrderTransition(locked.status, "release");
    if (locked.code_attempts >= MAX_CODE_ATTEMPTS) {
      throw new HttpError(409, "DELIVERY_CODE_LOCKED");
    }

    const expected = decryptDeliveryCode(
      locked.delivery_code_encrypted,
      env.FILE_ENCRYPTION_KEY,
    );
    if (!deliveryCodesMatch(expected, body.code)) {
      const attempts = locked.code_attempts + 1;
      await setCodeAttempts(locked.id, attempts, tx);
      return attempts >= MAX_CODE_ATTEMPTS ? "locked" : "invalid";
    }

    const updated = await transitionOrder(locked.id, locked.status, next, {}, tx);
    if (!updated) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    await createOrderEvent(
      {
        order_id: locked.id,
        actor_id: user.id,
        from_status: locked.status,
        to_status: next,
      },
      tx,
    );
    try {
      await recordLedgerMove(
        {
          type: "RELEASE",
          orderId: locked.id,
          userId: context.conversation.traveller_id,
          amountMinor: totalMinor,
        },
        tx,
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, "INVALID_ORDER_STATE");
      }
      throw error;
    }
    return "released";
  });

  if (outcome === "locked") {
    throw new HttpError(409, "DELIVERY_CODE_LOCKED");
  }
  if (outcome === "invalid") {
    throw new HttpError(409, "INVALID_DELIVERY_CODE");
  }

  return getOrder(user, orderId, env);
}

export async function disputeOrder(
  user: UserRecord,
  orderId: string,
  body: DisputeOrderBody,
  env: ApiEnv,
): Promise<Order> {
  const context = await loadOrderContext(orderId);
  if (
    user.id !== context.request.customer_id &&
    user.id !== context.conversation.traveller_id
  ) {
    throw new HttpError(403, "FORBIDDEN");
  }

  await withTransaction(async (tx) => {
    const locked = await lockOrder(orderId, tx);
    if (!locked) {
      throw new HttpError(404, "NOT_FOUND");
    }
    const next = requireOrderTransition(locked.status, "dispute");
    const updated = await transitionOrder(locked.id, locked.status, next, {}, tx);
    if (!updated) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    await createOrderEvent(
      {
        order_id: locked.id,
        actor_id: user.id,
        from_status: locked.status,
        to_status: next,
      },
      tx,
    );
    try {
      await createDispute(
        {
          order_id: locked.id,
          opened_by: user.id,
          reason: body.reason,
        },
        tx,
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, "INVALID_ORDER_STATE");
      }
      throw error;
    }
  });

  return getOrder(user, orderId, env);
}

export async function resolveOrder(
  admin: UserRecord,
  orderId: string,
  body: ResolveOrderBody,
  env: ApiEnv,
): Promise<Order> {
  if (!admin.is_admin) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const context = await loadOrderContext(orderId);
  const totalMinor = context.deal.item_price_minor + context.deal.fee_minor;
  const transition: OrderTransition =
    body.outcome === "COMPLETED" ? "resolveComplete" : "resolveRefund";

  await withTransaction(async (tx) => {
    const locked = await lockOrder(orderId, tx);
    if (!locked) {
      throw new HttpError(404, "NOT_FOUND");
    }
    const next = requireOrderTransition(locked.status, transition);
    const dispute = await findOpenDispute(locked.id, tx);
    if (!dispute) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    const resolved = await resolveOpenDispute(
      dispute.id,
      {
        resolution: body.resolution,
        resolved_by: admin.id,
        resolved_at: new Date(),
      },
      tx,
    );
    if (!resolved) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    const updated = await transitionOrder(locked.id, locked.status, next, {}, tx);
    if (!updated) {
      throw new HttpError(409, "INVALID_ORDER_STATE");
    }
    await createOrderEvent(
      {
        order_id: locked.id,
        actor_id: admin.id,
        from_status: locked.status,
        to_status: next,
      },
      tx,
    );
    try {
      if (body.outcome === "COMPLETED") {
        await recordLedgerMove(
          {
            type: "RELEASE",
            orderId: locked.id,
            userId: context.conversation.traveller_id,
            amountMinor: totalMinor,
          },
          tx,
        );
      } else {
        await recordLedgerMove(
          {
            type: "REFUND",
            orderId: locked.id,
            userId: context.request.customer_id,
            amountMinor: totalMinor,
          },
          tx,
        );
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, "INVALID_ORDER_STATE");
      }
      throw error;
    }
  });

  return getOrder(admin, orderId, env);
}

export async function listAdminDisputes(admin: UserRecord): Promise<AdminDispute[]> {
  if (!admin.is_admin) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const rows = await listDisputes();
  const disputes: AdminDispute[] = [];
  for (const row of rows) {
    const context = await loadOrderContext(row.order_id);
    const reason = disputeReasonSchema.safeParse(row.reason);
    if (!reason.success) {
      continue;
    }
    disputes.push({
      id: row.id,
      orderId: row.order_id,
      openedBy: row.opened_by,
      reason: reason.data,
      resolution: row.resolution,
      resolvedBy: row.resolved_by,
      createdAt: asIso(row.created_at),
      resolvedAt: row.resolved_at ? asIso(row.resolved_at) : null,
      orderStatus: context.order.status,
      requestTitle: context.request.title,
      conversationId: context.conversation.id,
      customerId: context.request.customer_id,
      travellerId: context.conversation.traveller_id,
      totalMinor: context.deal.item_price_minor + context.deal.fee_minor,
    });
  }
  return disputes;
}

export async function resolveDispute(
  admin: UserRecord,
  disputeId: string,
  body: ResolveOrderBody,
  env: ApiEnv,
): Promise<Order> {
  const dispute = await findDisputeById(disputeId);
  if (!dispute) {
    throw new HttpError(404, "NOT_FOUND");
  }
  return resolveOrder(admin, dispute.order_id, body, env);
}

export async function getReceiptUrl(
  user: UserRecord,
  orderId: string,
  storage: StorageProvider,
): Promise<{ url: string }> {
  const context = await loadOrderContext(orderId);
  if (!canOpenReceipt(user, context)) {
    throw new HttpError(403, "FORBIDDEN");
  }
  if (!context.order.receipt_url) {
    throw new HttpError(404, "NOT_FOUND");
  }
  return {
    url: await storage.createSignedUrl(context.order.receipt_url, "receipt", 60),
  };
}

export async function streamReceipt(
  user: UserRecord,
  orderId: string,
  storage: StorageProvider,
): Promise<{ body: Buffer; mime: "image/jpeg" | "image/png" }> {
  const context = await loadOrderContext(orderId);
  if (!canOpenReceipt(user, context)) {
    throw new HttpError(403, "FORBIDDEN");
  }
  if (!context.order.receipt_url) {
    throw new HttpError(404, "NOT_FOUND");
  }
  const body = await storage.get(context.order.receipt_url, "receipt");
  return { body, mime: detectStoredImageMime(body) };
}

