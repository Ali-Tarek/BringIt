import type { OrderStatus } from "@bringit/shared";
import { HttpError } from "../../http/errors.js";

export type OrderTransition =
  | "purchase"
  | "ship"
  | "release"
  | "cancel"
  | "dispute"
  | "resolveComplete"
  | "resolveRefund";

const TRANSITIONS: Record<
  OrderTransition,
  Partial<Record<OrderStatus, OrderStatus>>
> = {
  purchase: { FUNDED: "PURCHASED" },
  ship: { PURCHASED: "IN_TRANSIT" },
  release: { IN_TRANSIT: "COMPLETED" },
  cancel: { FUNDED: "REFUNDED" },
  dispute: {
    FUNDED: "DISPUTED",
    PURCHASED: "DISPUTED",
    IN_TRANSIT: "DISPUTED",
  },
  resolveComplete: { DISPUTED: "COMPLETED" },
  resolveRefund: { DISPUTED: "REFUNDED" },
};

export function nextOrderStatus(
  from: OrderStatus,
  transition: OrderTransition,
): OrderStatus | null {
  return TRANSITIONS[transition][from] ?? null;
}

export function requireOrderTransition(
  from: OrderStatus,
  transition: OrderTransition,
): OrderStatus {
  const next = nextOrderStatus(from, transition);
  if (!next) {
    throw new HttpError(409, "INVALID_ORDER_STATE");
  }
  return next;
}
