import { createHmac, timingSafeEqual } from "node:crypto";

function fieldString(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value);
}

export function concatenateTransactionHmacFields(obj: Record<string, unknown>): string {
  const order = (obj.order ?? {}) as Record<string, unknown>;
  const source = (obj.source_data ?? {}) as Record<string, unknown>;
  const fields = [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    order.id,
    obj.owner,
    obj.pending,
    source.pan,
    source.sub_type,
    source.type,
    obj.success,
  ];
  return fields.map(fieldString).join("");
}

export function verifyTransactionHmac(
  obj: Record<string, unknown>,
  receivedHmac: string,
  secret: string,
): boolean {
  const computed = createHmac("sha512", secret)
    .update(concatenateTransactionHmacFields(obj))
    .digest("hex");
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(receivedHmac, "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export function signTransactionHmac(
  obj: Record<string, unknown>,
  secret: string,
): string {
  return createHmac("sha512", secret)
    .update(concatenateTransactionHmacFields(obj))
    .digest("hex");
}
