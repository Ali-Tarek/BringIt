import {
  FAKE_WITHDRAWAL_DESTINATIONS,
  type AdminWithdrawal,
  type CreateWithdrawalBody,
  type Withdrawal,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import type { UserRecord } from "../auth/auth.repository.js";
import { findApprovedVerification } from "../verification/verification.repository.js";
import { availableBalanceMinor, recordLedgerMove } from "./ledger.js";
import {
  createWithdrawal,
  findUserNameEmail,
  findWithdrawalById,
  listAllWithdrawals,
  listWithdrawalsForUser,
  lockUser,
  markWithdrawalProcessed,
  withTransaction,
  type WithdrawalRecord,
} from "./wallet.repository.js";

function asIso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as {
    code?: string;
    sqlState?: string;
    cause?: unknown;
  };
  return (
    record.code === "23505" ||
    record.sqlState === "23505" ||
    isUniqueViolation(record.cause)
  );
}

function toWithdrawal(row: WithdrawalRecord): Withdrawal {
  return {
    id: row.id,
    userId: row.user_id,
    method: row.method,
    destination: row.destination,
    amountMinor: row.amount_minor,
    status: row.status,
    createdAt: asIso(row.created_at),
    processedAt: row.processed_at ? asIso(row.processed_at) : null,
  };
}

async function requireVerifiedUser(user: UserRecord): Promise<void> {
  const approved = await findApprovedVerification(user.id);
  if (!approved) {
    throw new HttpError(403, "VERIFICATION_REQUIRED");
  }
}

export async function requestWithdrawal(
  user: UserRecord,
  body: CreateWithdrawalBody,
): Promise<Withdrawal> {
  await requireVerifiedUser(user);
  if (body.destination !== FAKE_WITHDRAWAL_DESTINATIONS[body.method]) {
    throw new HttpError(400, "FAKE_DESTINATION_REQUIRED");
  }

  const created = await withTransaction(async (tx) => {
    await lockUser(user.id, tx);
    const available = await availableBalanceMinor(user.id, tx);
    if (available < body.amountMinor) {
      throw new HttpError(409, "INSUFFICIENT_BALANCE");
    }
    const withdrawal = await createWithdrawal(
      {
        user_id: user.id,
        method: body.method,
        destination: body.destination,
        amount_minor: body.amountMinor,
        status: "PENDING",
      },
      tx,
    );
    await recordLedgerMove(
      {
        type: "WITHDRAWAL_REQUEST",
        withdrawalId: withdrawal.id,
        userId: user.id,
        amountMinor: body.amountMinor,
      },
      tx,
    );
    return withdrawal;
  });

  return toWithdrawal(created);
}

export async function listMyWithdrawals(user: UserRecord): Promise<Withdrawal[]> {
  return (await listWithdrawalsForUser(user.id)).map(toWithdrawal);
}

export async function listAdminWithdrawals(
  admin: UserRecord,
): Promise<AdminWithdrawal[]> {
  if (!admin.is_admin) {
    throw new HttpError(403, "FORBIDDEN");
  }
  const rows = await listAllWithdrawals();
  const items: AdminWithdrawal[] = [];
  for (const row of rows) {
    const user = await findUserNameEmail(row.user_id);
    if (!user) {
      continue;
    }
    items.push({
      ...toWithdrawal(row),
      userName: user.name,
      userEmail: user.email,
    });
  }
  return items;
}

async function processWithdrawal(
  admin: UserRecord,
  withdrawalId: string,
  status: "PAID" | "REJECTED",
): Promise<Withdrawal> {
  if (!admin.is_admin) {
    throw new HttpError(403, "FORBIDDEN");
  }

  const updated = await withTransaction(async (tx) => {
    const existing = await findWithdrawalById(withdrawalId, tx);
    if (!existing) {
      throw new HttpError(404, "NOT_FOUND");
    }
    const marked = await markWithdrawalProcessed(
      existing.id,
      status,
      admin.id,
      tx,
    );
    if (!marked) {
      throw new HttpError(409, "INVALID_WITHDRAWAL_STATE");
    }
    try {
      await recordLedgerMove(
        {
          type: status === "PAID" ? "WITHDRAWAL_PAID" : "WITHDRAWAL_REJECTED",
          withdrawalId: marked.id,
          userId: marked.user_id,
          amountMinor: marked.amount_minor,
        },
        tx,
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, "INVALID_WITHDRAWAL_STATE");
      }
      throw error;
    }
    return marked;
  });

  return toWithdrawal(updated);
}

export async function markWithdrawalPaid(
  admin: UserRecord,
  withdrawalId: string,
): Promise<Withdrawal> {
  return processWithdrawal(admin, withdrawalId, "PAID");
}

export async function rejectWithdrawal(
  admin: UserRecord,
  withdrawalId: string,
): Promise<Withdrawal> {
  return processWithdrawal(admin, withdrawalId, "REJECTED");
}
